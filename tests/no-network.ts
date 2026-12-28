// Imported first by every test file, so that tests can never call the real Gemini API.
delete process.env.GEMINI_API_KEY;

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { hostname } = new URL(input instanceof Request ? input.url : input);
  if (hostname !== '127.0.0.1') throw new Error('Tests must not use the network.');
  return realFetch(input, init);
};
