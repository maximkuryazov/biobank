import { config } from "./config/config.js";
import { createServer } from "./server/server.js";

const { start, stop } = await createServer(config);

await start();

const signals = ["SIGINT", "SIGTERM"];
for (const signal of signals) {
  process.on(signal, async () => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    await stop();
    process.exit(0);
  });
}
