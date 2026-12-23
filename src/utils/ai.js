import { answerFromDemoData } from "../demo/assistant";
import { demoRole, supabase } from "../supabase";

const FALLBACK = "Sorry, I could not process that. Please try again.";

export const askAI = async (prompt, context) => {
  if (demoRole) return answerFromDemoData(prompt, context);

  try {
    const { data } = await supabase.auth.getSession();
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ prompt, context }),
    });
    const result = await response.json();
    return result.reply ?? result.error ?? FALLBACK;
  } catch (error) {
    console.error("AI error:", error);
    return FALLBACK;
  }
};
