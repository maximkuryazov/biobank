import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import Fastify from "fastify";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { Config } from "../config/config.js";
import { createDb } from "../db/createDb.js";
import { readyRoute } from "./routes/readyRoute.js";
import authPlugin from "./plugins/authPlugin.js";
import { pgErrorHandler } from "./plugins/pgErrorMapper.js";
import { authRoute } from "./routes/authRoute.js";
import { biobankStoragesRoute } from "./routes/biobankStoragesRoute.js";
import { biomaterialTypesRoute } from "./routes/biomaterialTypesRoute.js";
import { healthRoute } from "./routes/healthRoute.js";
import { locationsRoute } from "./routes/locationsRoute.js";
import { profileRoute } from "./routes/profileRoute.js";
import { projectsRoute } from "./routes/projectsRoute.js";
import { samplesRoute } from "./routes/samplesRoute.js";
import { sampleImportJobsRoute } from "./routes/sampleImportJobsRoute.js";
import { standsRoute } from "./routes/standsRoute.js";
import { standTypesRoute } from "./routes/standTypesRoute.js";
import { statusesRoute } from "./routes/statusesRoute.js";
import { transfersRoute } from "./routes/transfersRoute.js";
import { draftsRoute } from "./routes/draftsRoute.js";
import { startSampleImportWorker } from "../services/sampleImportWorker.js";
import { locksRoute } from "./routes/locksRoute.js";

export async function createServer(config: Config) {
  const app = Fastify({
    logger: {
      level: config.NODE_ENV === "development" ? "debug" : "info",
      transport:
        config.NODE_ENV === "development"
          ? {
              target: "pino-pretty",
              options: {
                translateTime: "HH:MM:ss Z",
                ignore: "pid,hostname",
              },
            }
          : undefined,
    },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(swagger, {
    openapi: {
      openapi: "3.0.0",
      info: {
        title: "Biobank API",
        description: "REST API для управления биологическими образцами",
        version: "1.0.0",
      },
      servers: [{ url: "http://localhost:3001" }],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  await app.register(swaggerUI, {
    routePrefix: "/docs",
    uiConfig: { docExpansion: "list", deepLinking: true },
    staticCSP: true,
  });

  await app.register(cors, { origin: true });

  const {
    instance: db,
    migrate,
    destroy: destroyDb,
  } = createDb(config.DATABASE_URL);
  app.decorate("db", db);
  app.decorate("config", config);

  app.log.info("Running database migrations");
  await migrate();
  app.log.info("Database migrations completed");

  await app.register(healthRoute);

  await app.register(authPlugin, { config });

  app.setErrorHandler(pgErrorHandler);
  await app.register(readyRoute);
  await app.register(authRoute);

  await app.register(locksRoute);
  await app.register(samplesRoute);
  await app.register(sampleImportJobsRoute);
  await app.register(projectsRoute);
  await app.register(locationsRoute);
  await app.register(biomaterialTypesRoute);
  await app.register(biobankStoragesRoute);
  await app.register(statusesRoute);
  await app.register(standsRoute);
  await app.register(standTypesRoute);
  await app.register(transfersRoute);
  await app.register(profileRoute);
  await app.register(draftsRoute);

  const stopSampleImportWorker = await startSampleImportWorker(db, app.log);

  async function start() {
    try {
      await app.listen({ port: config.PORT, host: config.HOST });
      app.log.info(
        { host: config.HOST, port: config.PORT },
        "Biobank API server started",
      );
    } catch (error) {
      app.log.fatal(error, "Failed to start server");
      process.exit(1);
    }
  }

  async function stop() {
    await stopSampleImportWorker();
    await app.close();
    await destroyDb();
  }

  return { app, start, stop };
}