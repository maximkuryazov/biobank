import jwt from "jsonwebtoken";

export type TestRole = "admin" | "laborant" | "monitor";

export type TestAppHandle = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  app: any;
  token: string;
  headers: Record<string, string>;
  close: () => Promise<void>;
};

export async function createTestServerApp(
  role: TestRole = "admin",
): Promise<TestAppHandle> {
  const { createServer } = await import("../../src/server/server");
  const { config } = await import("../../src/config/config");
  const { app } = await createServer(config);
  await app.ready();
  const token = jwt.sign(
    { username: `test_${role}`, role },
    process.env.JWT_SECRET as string,
  );
  return {
    app,
    token,
    headers: { authorization: `Bearer ${token}` },
    close: async () => {
      await app.close();
    },
  };
}
