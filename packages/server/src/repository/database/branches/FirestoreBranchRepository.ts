import {
  getBranchPrefixLength,
  type Branch,
  type Call,
  type CustomerDebrief,
  type Message,
} from 'src/entities';
import { NotFoundError } from 'src/errors';
import { FirestoreCallRepository } from '../calls';
import { FirestoreMessageRepository } from '../messages';
import { Firebase } from '../utils';
import type { BranchRepository } from './BranchRepository';

/**
 * Firebase implementation of call repository
 */
export class FirestoreBranchRepository implements BranchRepository {
  static readonly COLLECTION = 'branches';

  /**
   * Get all branches of a call, ordered by creation time in descending order
   * @returns a list of all branches of the given call
   */
  async getAllBranchesOfCall(callId: string): Promise<Branch[]> {
    const db = Firebase.getInstance();
    const query = db
      .collection(FirestoreBranchRepository.COLLECTION)
      .where('parentId', '==', callId)
      .orderBy('createdAt', 'desc');

    const snapshot = await query.get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Branch);
  }

  /**
   * Gets a branch with a given ID
   * @param branchId - The id of the Branch to get
   * @returns the Branch object
   */
  async getBranch(branchId: string): Promise<Branch> {
    const db = Firebase.getInstance();
    const docRef = db.collection(FirestoreBranchRepository.COLLECTION).doc(branchId);
    const snapshot = await docRef.get();

    if (!snapshot.exists) {
      throw new NotFoundError('Branch', branchId);
    }

    return { id: snapshot.id, ...snapshot.data() } as Branch;
  }

  /**
   * Creates a branch from a given call and branch index
   * @param callId The id of the call to branch from
   * @param branchIndex The original message to replace; only earlier messages are copied
   */
  async createBranchFromCall(callId: string, branchIndex: number): Promise<string> {
    const db = Firebase.getInstance();
    const collectionRef = db.collection(FirestoreBranchRepository.COLLECTION);

    const callSnapshot = await db.collection(FirestoreCallRepository.COLLECTION).doc(callId).get();
    if (!callSnapshot.exists) {
      throw new NotFoundError('Call', callId);
    }

    const messagesSnapshot = await db
      .collection(FirestoreCallRepository.COLLECTION)
      .doc(callId)
      .collection(FirestoreMessageRepository.COLLECTION)
      .orderBy('createdAt', 'asc')
      .get();

    const prefixLength = getBranchPrefixLength(branchIndex, messagesSnapshot.size);

    const messagesToCopy = messagesSnapshot.docs
      .slice(0, prefixLength)
      .map((doc) => doc.data() as Omit<Message, 'id'>);

    const callData = callSnapshot.data() as Omit<Call, 'id'>;
    const docRef = collectionRef.doc();
    const branchMessagesRef = docRef.collection(FirestoreMessageRepository.COLLECTION);

    // firebase batches are capped to 500; branch doc + up to 499 messages
    const firstBatch = db.batch();
    firstBatch.set(docRef, {
      ...callData,
      createdAt: new Date().toISOString(),
      parentId: callId,
      branchIndex,
    });
    for (const message of messagesToCopy.slice(0, 499)) {
      firstBatch.set(branchMessagesRef.doc(), message);
    }

    const commits: Promise<FirebaseFirestore.WriteResult[]>[] = [firstBatch.commit()];

    // Remaining messages in batches of 500
    for (let i = 499; i < messagesToCopy.length; i += 500) {
      const batch = db.batch();
      for (const message of messagesToCopy.slice(i, i + 500)) {
        batch.set(branchMessagesRef.doc(), message);
      }
      commits.push(batch.commit());
    }

    await Promise.all(commits);
    return docRef.id;
  }

  /**
   * Saves the customer's debrief in Firestore if the branch does not have one yet.
   *
   *
   * @param branchId - The id of the branch receiving the debrief
   * @param debrief - The validated candidate, generated before this method is called
   * @returns the debrief stored on the branch after the transaction succeeds
   * @throws If the branch does not exist or the transaction fails.
   */
  async setCustomerDebriefIfAbsent(
    branchId: string,
    debrief: CustomerDebrief,
  ): Promise<CustomerDebrief> {
    const db = Firebase.getInstance();
    const ref = db.collection(FirestoreBranchRepository.COLLECTION).doc(branchId);

    return db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new NotFoundError('Branch', branchId);

      const branch = snapshot.data() as Omit<Branch, 'id'>;
      // A competing request may already have saved a debrief. Reuse that exact value.
      if (branch.customerDebrief !== null && branch.customerDebrief !== undefined) {
        return branch.customerDebrief;
      }

      // Update only the debrief field so the branch's other stored data is preserved.
      transaction.update(ref, { customerDebrief: debrief });
      return debrief;
    });
  }

  /**
   * Inserts a branch object, overwriting if a branch with the same ID already exists.
   * @param branch - The branch to insert or overwrite
   */
  async setBranch(branch: Branch): Promise<void> {
    const db = Firebase.getInstance();
    const { id, ...data } = branch;
    await db.collection(FirestoreBranchRepository.COLLECTION).doc(id).set(data);
  }

  /**
   * Deletes a branch by its id
   * @param branchId - The id of the branch to delete
   */
  async deleteBranch(branchId: string): Promise<void> {
    const db = Firebase.getInstance();
    await db.collection(FirestoreBranchRepository.COLLECTION).doc(branchId).delete();
  }
}
