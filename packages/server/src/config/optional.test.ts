import { describe, expect, it } from 'vitest';
import { optionalService } from './optional';

describe('optionalService', () => {
  it('returns what the builder returns, including null', async () => {
    expect(await optionalService('x', () => 'built')).toBe('built');
    expect(await optionalService('x', async () => null)).toBeNull();
  });

  it('returns null and warns when the builder throws', async () => {
    const warnings: string[] = [];
    const result = await optionalService(
      'sentiment',
      async () => {
        throw new Error('model files not found');
      },
      (message) => warnings.push(message),
    );

    expect(result).toBeNull();
    expect(warnings).toEqual(['[recall] sentiment disabled: model files not found']);
  });
});
