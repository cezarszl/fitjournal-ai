export function requireTestDatabaseUrl(): string {
  const test = process.env.TEST_DATABASE_URL;
  const development = process.env.DATABASE_URL;
  if (!test || !development) throw new Error("Both TEST_DATABASE_URL and DATABASE_URL are required");

  const testUrl = new URL(test);
  const devUrl = new URL(development);
  if (
    testUrl.pathname !== "/fitjournal_test" ||
    testUrl.hostname !== "127.0.0.1" ||
    testUrl.port !== "5433" ||
    testUrl.host !== devUrl.host ||
    testUrl.username !== devUrl.username ||
    testUrl.password !== devUrl.password ||
    testUrl.pathname === devUrl.pathname
  ) {
    throw new Error("Integration tests require the separate local fitjournal_test database");
  }
  return test;
}
