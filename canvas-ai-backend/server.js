import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import fetch from "node-fetch";
import OpenAI from "openai";


dotenv.config();
const app = express();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(cors({ origin: "http://localhost:5173" }));
app.use(bodyParser.json({ limit: "50mb" }));
app.use(bodyParser.urlencoded({ limit: "50mb", extended: true }));
// Test endpoint
app.get("/", (req, res) => res.send("Backend running"));

// --- Remove Background Endpoint using remove.bg ---
app.post("/api/remove-background", async (req, res) => {
  const { imageBase64 } = req.body;
  if (!imageBase64) return res.status(400).json({ error: "Image missing" });

  try {
    const response = await fetch("https://api.remove.bg/v1.0/removebg", {
      method: "POST",
      headers: {
        "X-Api-Key": process.env.REMOVE_BG_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        image_file_b64: imageBase64.replace(/^data:image\/png;base64,/, ""),
        size: "auto",
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res
        .status(response.status)
        .json({ error: "Remove.bg API error", details: errText });
    }

    // --- Get binary image ---
    const arrayBuffer = await response.arrayBuffer();
    const base64Image = Buffer.from(arrayBuffer).toString("base64");

    res.json({ result: base64Image }); // send base64 to frontend
  } catch (err) {
    console.error(err);
    res
      .status(500)
      .json({ error: "Background removal failed", details: err.message });
  }
});


app.post("/api/execute-command", async (req, res) => {
  const { command } = req.body;
  if (!command) return res.status(400).json({ error: "Command missing" });

  try {
    const prompt = `
      You are an image editor assistant.
      Convert user command into JSON with following structure:
      {
        "action": "draw_circle" | "adjust_brightness",
        "color": "<color>",
        "x": <number>,
        "y": <number>,
        "radius": <number>,
        "percent": <number>
      }
      Command: "${command}"
      Only return valid JSON.
    `;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo", // safe and widely available
      messages: [{ role: "user", content: prompt }],
      max_tokens: 200,
    });

    const message = completion.choices[0].message.content.trim();
    const actionJSON = JSON.parse(message);

    res.json(actionJSON);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "AI command execution failed" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
