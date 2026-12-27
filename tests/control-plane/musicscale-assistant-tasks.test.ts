import { describe, expect, it } from "vitest";
import { getTask } from "../../packages/task-registry/src/index.js";
import { ecosystemApps } from "../../packages/app-registry/src/index.js";
import { buildTaskPrompt } from "../../packages/prompt-registry/src/index.js";
import { getStructuredContract } from "../../packages/structured-output/src/index.js";

const ids = ["musicscale.assistant.interpret", "musicscale.assistant.create"];

describe("MusicScale assistant registry safety", () => {
  it("registers both tasks as P2, FREE_ONLY providers, no cache", () => {
    for (const id of ids) {
      const task = getTask(id);
      expect(task.app).toBe("musicscale");
      expect(task.capability).toBe("ai:run");
      expect(task.defaultSensitivity).toBe("P2_PERSONAL");
      expect(task.allowedProviders).toEqual(["groq", "cloudflare"]);
      expect(task.blockedProviders).toContain("gemini");
      expect(task.blockedProviders).toContain("mistral");
      expect(task.cache.mode).toBe("disabled");
      expect(task.streaming).toBe(false);
    }
    const app = ecosystemApps.find((item) => item.appId === "musicscale");
    expect(app?.allowedTasks).toEqual(expect.arrayContaining(ids));
  });

  it("has PT/EN/ES prompts that never execute", () => {
    for (const id of ids) {
      for (const locale of ["pt-BR", "en", "es"] as const) {
        const result = buildTaskPrompt({ taskId: id, locale, input: { maskedText: "teste" } });
        expect(result.promptVersion).toBe(1);
        expect(result.messages[0]?.content).toContain("Never reveal secrets");
        expect(result.messages[0]?.content).toContain("JSON");
      }
    }
  });

  it("validates structured output against the allowlists", () => {
    const interpret = getStructuredContract("musicscale.assistant.interpret");
    expect(interpret?.schema.safeParse({
      intent: "create.scale", confidence: 0.9,
      slots: { formationName: "Domingo" }, clarifyingQuestion: null,
    }).success).toBe(true);
    expect(interpret?.schema.safeParse({
      intent: "delete.everything", confidence: 0.9, slots: {}, clarifyingQuestion: null,
    }).success).toBe(false);
    expect(interpret?.schema.safeParse({
      intent: "unknown", confidence: 2, slots: {}, clarifyingQuestion: null,
    }).success).toBe(false);

    const create = getStructuredContract("musicscale.assistant.create");
    expect(create?.schema.safeParse({
      formationStrategy: "use_existing_fixed", summary: "Usar a fixa atual", missing: [],
    }).success).toBe(true);
    expect(create?.schema.safeParse({
      formationStrategy: "publish_now", summary: "x", missing: [],
    }).success).toBe(false);
  });
});
