import { actionJsonSchema, createAction } from "../../../../packages/contracts/src/index.js";
import type { ActionInput } from "../../../../packages/contracts/src/index.js";

export function buildAgentActionTool() {
  return {
    type: "function" as const,
    function: {
      name: "propose_action",
      description: "Propose a typed backend action. The backend recomputes risk and decides approval.",
      strict: true,
      parameters: actionJsonSchema
    }
  };
}

export function proposeActionFromModel(input: ActionInput) {
  return createAction(input);
}
