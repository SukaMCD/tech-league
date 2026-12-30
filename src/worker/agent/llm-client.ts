import { GoogleGenAI, type Content, type FunctionDeclaration, type Part, type Schema, Type } from "@google/genai";
import type { Env } from "../types";

export interface JsonSchemaProperty {
  type: "string" | "number" | "integer" | "boolean" | "array" | "object";
  description?: string;
  enum?: string[];
  items?: JsonSchemaProperty;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, JsonSchemaProperty>;
    required?: string[];
  };
}

export interface LlmToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type LlmMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: LlmToolCall[] }
  | { role: "tool"; toolCallId: string; toolName: string; content: string };

export interface LlmTurnResponse {
  provider: "gemini" | "groq";
  model: string;
  thought: string | null;
  toolCalls: LlmToolCall[];
  finalText: string | null;
  fallbackTriggered: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapJsonTypeToGemini(type: JsonSchemaProperty["type"]): Type {
  switch (type) {
    case "string":
      return Type.STRING;
    case "number":
      return Type.NUMBER;
    case "integer":
      return Type.INTEGER;
    case "boolean":
      return Type.BOOLEAN;
    case "array":
      return Type.ARRAY;
    case "object":
      return Type.OBJECT;
  }
}

function toGeminiSchema(prop: JsonSchemaProperty): Schema {
  const schema: Schema = {
    type: mapJsonTypeToGemini(prop.type),
    description: prop.description,
  };
  if (prop.enum) {
    schema.enum = prop.enum;
  }
  if (prop.items) {
    schema.items = toGeminiSchema(prop.items);
  }
  if (prop.properties) {
    schema.properties = Object.fromEntries(
      Object.entries(prop.properties).map(([k, v]) => [k, toGeminiSchema(v)]),
    );
  }
  if (prop.required) {
    schema.required = prop.required;
  }
  return schema;
}

function toGeminiDeclarations(tools: LlmToolDefinition[]): FunctionDeclaration[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: {
      type: Type.OBJECT,
      properties: Object.fromEntries(
        Object.entries(t.parameters.properties).map(([k, v]) => [
          k,
          toGeminiSchema(v),
        ]),
      ),
      required: t.parameters.required,
    },
  }));
}

function toGeminiContents(messages: LlmMessage[]): Content[] {
  const contents: Content[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      contents.push({
        role: "user",
        parts: [{ text: msg.content }],
      });
    } else if (msg.role === "assistant") {
      const parts: Part[] = [];
      if (msg.content) {
        parts.push({ text: msg.content });
      }
      if (msg.toolCalls) {
        for (const tc of msg.toolCalls) {
          parts.push({
            functionCall: {
              name: tc.name,
              args: tc.args,
            },
          });
        }
      }
      contents.push({ role: "model", parts });
    } else if (msg.role === "tool") {
      let parsedResponse: Record<string, unknown>;
      try {
        const obj: unknown = JSON.parse(msg.content);
        parsedResponse =
          obj !== null && typeof obj === "object" && !Array.isArray(obj)
            ? (obj as Record<string, unknown>)
            : { result: obj };
      } catch {
        parsedResponse = { result: msg.content };
      }

      const part: Part = {
        functionResponse: {
          name: msg.toolName,
          response: parsedResponse,
        },
      };

      // Group consecutive tool responses into one user turn as required by Gemini
      const prev = contents[contents.length - 1];
      if (
        prev &&
        prev.role === "user" &&
        prev.parts?.every((p) => "functionResponse" in p)
      ) {
        prev.parts.push(part);
      } else {
        contents.push({ role: "user", parts: [part] });
      }
    }
  }
  return contents;
}

async function callGeminiOnce(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: LlmMessage[];
  tools: LlmToolDefinition[];
}): Promise<Omit<LlmTurnResponse, "fallbackTriggered">> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const response = await ai.models.generateContent({
    model: params.model,
    contents: toGeminiContents(params.messages),
    config: {
      systemInstruction: params.systemPrompt,
      temperature: 0.1,
      tools: [{ functionDeclarations: toGeminiDeclarations(params.tools) }],
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const textParts: string[] = [];
  const toolCalls: LlmToolCall[] = [];

  for (const part of parts) {
    if (part.text) {
      textParts.push(part.text);
    }
    if (part.functionCall?.name) {
      toolCalls.push({
        id: `call_${crypto.randomUUID().slice(0, 10)}`,
        name: part.functionCall.name,
        args: (part.functionCall.args as Record<string, unknown>) ?? {},
      });
    }
  }

  const combinedText = textParts.join("\n").trim() || null;

  return {
    provider: "gemini",
    model: params.model,
    thought: toolCalls.length > 0 ? combinedText : null,
    toolCalls,
    finalText: toolCalls.length === 0 ? combinedText : null,
  };
}

interface GroqChoiceMessage {
  content?: string | null;
  tool_calls?: Array<{
    id?: string;
    function?: {
      name?: string;
      arguments?: string;
    };
  }>;
}

interface GroqApiResponse {
  choices?: Array<{
    message?: GroqChoiceMessage;
  }>;
  error?: { message?: string };
}

async function callGroqFallback(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: LlmMessage[];
  tools: LlmToolDefinition[];
}): Promise<Omit<LlmTurnResponse, "fallbackTriggered">> {
  const groqMessages: Array<Record<string, unknown>> = [
    { role: "system", content: params.systemPrompt },
  ];

  for (const msg of params.messages) {
    if (msg.role === "user") {
      groqMessages.push({ role: "user", content: msg.content });
    } else if (msg.role === "assistant") {
      const entry: Record<string, unknown> = {
        role: "assistant",
        content: msg.content || null,
      };
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        entry.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.args),
          },
        }));
      }
      groqMessages.push(entry);
    } else if (msg.role === "tool") {
      groqMessages.push({
        role: "tool",
        tool_call_id: msg.toolCallId,
        name: msg.toolName,
        content: msg.content,
      });
    }
  }

  const groqTools = params.tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      temperature: 0.1,
      messages: groqMessages,
      tools: groqTools,
      tool_choice: "auto",
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Groq API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as GroqApiResponse;
  const message = data.choices?.[0]?.message;
  const rawToolCalls = message?.tool_calls ?? [];

  const toolCalls: LlmToolCall[] = rawToolCalls
    .filter((tc) => Boolean(tc.function?.name))
    .map((tc) => {
      let args: Record<string, unknown> = {};
      if (tc.function?.arguments) {
        try {
          args = JSON.parse(tc.function.arguments) as Record<string, unknown>;
        } catch {
          args = {};
        }
      }
      return {
        id: tc.id ?? `call_${crypto.randomUUID().slice(0, 10)}`,
        name: tc.function!.name!,
        args,
      };
    });

  const text = message?.content?.trim() || null;

  return {
    provider: "groq",
    model: params.model,
    thought: toolCalls.length > 0 ? text : null,
    toolCalls,
    finalText: toolCalls.length === 0 ? text : null,
  };
}

export async function callLlmWithFallback(params: {
  env: Env;
  systemPrompt: string;
  messages: LlmMessage[];
  tools: LlmToolDefinition[];
}): Promise<LlmTurnResponse> {
  const geminiKey = params.env.GEMINI_API_KEY?.trim();
  const geminiModel = params.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const groqKey = params.env.GROQ_API_KEY?.trim();
  const groqModel = params.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";

  let lastGeminiError: unknown = null;

  if (geminiKey) {
    // Primary + 2 retries with backoff (total up to 3 attempts)
    const backoffs = [0, 500, 1200];
    for (let attempt = 0; attempt < backoffs.length; attempt++) {
      if (backoffs[attempt] > 0) {
        await sleep(backoffs[attempt]);
      }
      try {
        const result = await callGeminiOnce({
          apiKey: geminiKey,
          model: geminiModel,
          systemPrompt: params.systemPrompt,
          messages: params.messages,
          tools: params.tools,
        });
        return { ...result, fallbackTriggered: false };
      } catch (err) {
        lastGeminiError = err;
      }
    }
  }

  if (groqKey) {
    const result = await callGroqFallback({
      apiKey: groqKey,
      model: groqModel,
      systemPrompt: params.systemPrompt,
      messages: params.messages,
      tools: params.tools,
    });
    return { ...result, fallbackTriggered: true };
  }

  const msg =
    lastGeminiError instanceof Error
      ? lastGeminiError.message
      : "GEMINI_API_KEY tidak dikonfigurasi dan GROQ_API_KEY fallback tidak tersedia.";
  throw new Error(`Gagal memanggil LLM: ${msg}`);
}
