/** Share a question or flashcard to the Chavruta group chat (chat_messages) WITHOUT revealing the answer. */
export async function shareToChavrutaChat(params: {
  playerName: string;
  kind: "שאלה אמריקאית" | "שאלה פתוחה" | "כרטיסיית מושג";
  subchapterOrUnit: string;
  promptText: string;
}): Promise<boolean> {
  const cleanPrompt = params.promptText.trim().slice(0, 900);
  const text = `🤝 שיתוף ${params.kind} (${params.subchapterOrUnit}):\n${cleanPrompt}\n\n💬 מה דעתכם? (התשובה לא נחשפה)`;
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerName: params.playerName, text }),
  });
  return res.ok;
}
