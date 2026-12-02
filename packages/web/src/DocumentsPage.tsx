/**
 * Frontend for Documents Page. 
 * It basically connects rag injestor to the front end
*/
import { useState, type FormEvent } from 'react';
import { api } from './api';
import NavBar from './components/NavBar';

// Matches backend's upload limit
const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * React component for the documents page. 
 * It is the frontend for the rag injestor, so documents can be uploaded to rag.
 */
export default function DocumentsPage() {
    // states that track the selected file and prevent submissions while processing.
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);

    // states that show the result of the upload.
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Upload the selected document without reloading the page.
    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!file || isUploading) return;

        // Clear messages from the previous attempt.
        setError(null);
        setSuccess(null);

        // Ensureing that the file extension is supported
        if (!/\.(txt|md|pdf)$/i.test(file.name)) {
            setError('Please select a TXT, Markdown, or PDF document.');
            return;
        }

        // Reject oversized files before sending them to the server.
        if (file.size > MAX_FILE_BYTES) {
            setError('Please select a document no larger than 10 MiB.');
            return;
        }

        // Show the loading state after the selected file passes validation.
        setIsUploading(true);

        try {
            const { document } = await api.uploadDocument(file);

            // Confirm which document was processed and how many chunks were stored.
            setSuccess(
                `${document.originalName} was processed successfully. ` +
                `${document.chunksStored} text chunks were stored.`,
            );
        } catch (error) {
            setError(
                error instanceof Error ? error.message : 'The document could not be uploaded.',
            );
        } finally {
            setIsUploading(false);
        }
    }

    return (
        <div className="min-h-screen w-full">
            <NavBar />

            {/* Center the upload form. */}
            <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
                {/* Explain the purpose of the uploaded documents. */}
                <div className="flex flex-col gap-1">
                    <h1 className="text-3xl font-semibold">Upload Reference Documents</h1>
                    <p className="text-sm text-slate-500">
                        Upload policy documents for use as reference material.
                    </p>
                </div>

                {/* Submits the selected file using the api. */}
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <label className="flex flex-col gap-2">
                        <span className="text-sm font-medium">Document</span>

                        {/* Select one file and clear feedback when the selection changes. */}
                        <input
                            type="file"
                            accept=".txt,.md,.pdf"
                            required
                            disabled={isUploading}
                            aria-describedby="document-help"
                            onChange={(event) => {
                                setFile(event.target.files?.[0] ?? null);
                                setError(null);
                                setSuccess(null);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
                        />
                        {/* Display the supported formats and size limit before submission. */}
                        <span id="document-help" className="text-sm text-slate-500">
                            TXT, Markdown, or PDF. Maximum size: 10 MiB. One document per upload.
                        </span>
                    </label>

                    {/* Display an unsuccessful upload. */}
                    {error && (
                        <p role="alert" className="text-sm text-red-600">
                            {error}
                        </p>
                    )}

                    {/* Confirm successful upload. */}
                    {success && (
                        <p role="status" className="text-sm text-green-700">
                            {success}
                        </p>
                    )}

                    {/* Disable submission until a file is selected or processing finishes. */}
                    <button
                        type="submit"
                        disabled={!file || isUploading}
                        className="self-start rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {isUploading ? 'Uploading and processing...' : 'Upload document'}
                    </button>
                </form>
            </main>
        </div>
    );
}