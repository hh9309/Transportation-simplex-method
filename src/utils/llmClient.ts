/**
 * Direct Client-Side LLM Call Utility
 * Designed for serverless/GitHub Pages execution using user-provided API Keys.
 */

export interface LlmConfig {
  apiKey: string;
  selectedModel: "gemini-3.5-flash" | "deepseek-v4-pro";
  geminiModelId?: string;
  deepseekModelId?: string;
  deepseekBaseUrl?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  reasoning?: string; // DeepSeek V4 Pro reasoning chain
}

export async function callLlmDirect(
  config: LlmConfig,
  messages: ChatMessage[],
  systemInstruction?: string
): Promise<{ content: string; reasoning?: string }> {
  if (!config.apiKey) {
    throw new Error("请先设置大模型 API-Key！");
  }

  if (config.selectedModel === "gemini-3.5-flash") {
    // Standard Gemini developer endpoint
    const modelId = config.geminiModelId || "gemini-2.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${config.apiKey}`;

    // Map chat history to Gemini format
    // Gemini API structure for chats is: { role: "user"|"model", parts: [{ text: "..." }] }
    const geminiContents = messages.map(msg => ({
      role: msg.role === "user" ? "user" : "model",
      parts: [{ text: msg.content }]
    }));

    // If systemInstruction is defined, prepend/inject it
    const requestBody = {
      contents: geminiContents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 2048,
      },
      systemInstruction: systemInstruction ? {
        parts: [{ text: systemInstruction }]
      } : undefined
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      let errMsg = "Gemini API 错误";
      try {
        const parsed = JSON.parse(errText);
        errMsg = parsed.error?.message || errMsg;
      } catch (e) {
        errMsg = errText || errMsg;
      }
      throw new Error(errMsg);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini 未返回任何文本内容，可能触发了安全或长度限制。");
    }

    return { content: text };
  } else {
    // DeepSeek V4 Pro / DeepSeek Chat endpoint
    const baseUrl = config.deepseekBaseUrl || "https://api.deepseek.com";
    const modelId = config.deepseekModelId || "deepseek-v4-pro";
    const url = `${baseUrl.replace(/\/$/, "")}/v1/chat/completions`;

    // Construct standard OpenAI chat payload
    const formattedMessages = [];
    if (systemInstruction) {
      formattedMessages.push({ role: "system", content: systemInstruction });
    }
    
    messages.forEach(msg => {
      formattedMessages.push({
        role: msg.role,
        content: msg.content
      });
    });

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: modelId,
        messages: formattedMessages,
        temperature: 0.3, // DeepSeek R1 benefits from lower temp
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      let errMsg = "DeepSeek API 错误";
      try {
        const parsed = JSON.parse(errText);
        errMsg = parsed.error?.message || errMsg;
      } catch (e) {
        errMsg = errText || errMsg;
      }
      throw new Error(errMsg);
    }

    const data = await response.json();
    const choice = data.choices?.[0]?.message;
    if (!choice) {
      throw new Error("DeepSeek 未返回有效的回复消息。");
    }

    return {
      content: choice.content || "",
      reasoning: choice.reasoning_content || undefined
    };
  }
}
