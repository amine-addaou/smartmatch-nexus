async function testAI() {
  console.log("Calling Pollinations AI...");
  const res = await fetch("https://text.pollinations.ai/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [
        { role: "system", content: "Tu es Nexus AI, l'assistant souverain d'orientation et de recrutement SmartMatch Nexus." },
        { role: "user", content: "Bonjour, donne-moi 3 conseils pour mon CV de développeur." }
      ],
      model: "openai"
    })
  });
  console.log("Status:", res.status);
  const text = await res.text();
  console.log("AI Response:", text);
}

testAI().catch(console.error);

