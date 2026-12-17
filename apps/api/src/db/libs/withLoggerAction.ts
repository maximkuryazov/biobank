import type { DbActionDeps } from "../../types/DbActionDeps.js";

type ActionFn<I, O> = (deps: DbActionDeps, payload: I) => Promise<O>;

export function withLoggerAction<I, O>(
  name: string,
  action: ActionFn<I, O>,
): ActionFn<I, O> {
  return async function withLoggerAction(deps, payload) {
    const logger = deps.logger.child({ action: name });

    logger.debug({ payload }, "db action start");

    const startTime = Date.now();

    try {
      const actionRes = await action({ ...deps, logger }, payload);

      const duration = Date.now() - startTime;
      logger.debug(
        {
          actionRes: Array.isArray(actionRes)
            ? {
                count: actionRes.length,
                ids: actionRes.map((el) => (el as { id?: unknown }).id),
              }
            : actionRes,
          duration,
        },
        "db action finish",
      );

      return actionRes;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error({ error, duration }, "db action error");

      throw error;
    }
  };
}
