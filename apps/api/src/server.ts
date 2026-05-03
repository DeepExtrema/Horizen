import Fastify from "fastify";
import { actionJsonSchema, createAction } from "../../../packages/contracts/src/index.js";
import { ActionExecutor } from "./actions/actionExecutor.js";
import { InMemoryActionStore } from "./actions/inMemoryActionStore.js";

export function buildApp() {
  const app = Fastify({ logger: false });
  const store = new InMemoryActionStore();
  const executor = new ActionExecutor(store);

  app.get("/health", async () => ({
    ok: true,
    service: "policy-action-api"
  }));

  app.post(
    "/actions",
    {
      schema: {
        body: actionJsonSchema
      }
    },
    async (request, reply) => {
      const action = createAction(request.body as Parameters<typeof createAction>[0]);
      await executor.requestAction(action);
      return reply.code(202).send(action);
    }
  );

  app.post("/actions/:id/approvals", async (request, reply) => {
    const params = request.params as { id: string };
    const body = request.body as { approverId: string; roles: string[] };
    await executor.approveAction(params.id, { id: body.approverId, roles: body.roles });
    return reply.code(202).send({ accepted: true });
  });

  return app;
}
