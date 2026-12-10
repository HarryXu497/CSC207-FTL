/**
 * Builds an optional service. If building it fails, the service is turned off (its routes answer
 * 503) and the server still starts.
 */
export async function optionalService<T>(
  name: string,
  build: () => T | Promise<T>,
  warn: (message: string) => void = console.warn,
): Promise<T | null> {
  try {
    return await build();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    warn(`[recall] ${name} disabled: ${reason}`);
    return null;
  }
}
