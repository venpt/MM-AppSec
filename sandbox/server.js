const express = require("express");
const fs = require("fs");
const path = require("path");
const ejs = require("ejs");
const pdfParse = require("pdf-parse");
const { exec } = require("child_process");

const app = express();
const PORT = 4000;

app.get("/read", (req, res) => {
  const { file } = req.query;

  if (!file) {
    return res.status(400).json({ error: "Missing file parameter" });
  }

  const filePath = path.join("/var/www/exports", file);

  fs.readFile(filePath, "utf8", (err, data) => {
    if (err) {
      return res.status(404).json({ error: "File not found" });
    }
    res.type("text/plain").send(data);
  });
});

app.get("/read-image", (req, res) => {
  const { file } = req.query;

  if (!file) {
    return res.status(400).json({ error: "Missing file parameter" });
  }

  const basePath = "/var/www/images/";
  const filePath = basePath + file;

  if (!filePath.startsWith(basePath)) {
    return res.status(400).send("Invalid path");
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      return res.status(404).send("Image not found");
    }
    res.type("image/jpeg").send(data);
  });
});

app.get("/read-log", (req, res) => {
  const { file } = req.query;

  if (!file) {
    return res.status(400).json({ error: "Missing file parameter" });
  }

  const filePath = "/var/www/chat-logs/" + file;

  fs.readFile(filePath, "utf8", (err, data) => {
    if (err) {
      return res.status(404).send("Log not found");
    }
    res.type("text/plain").send(data);
  });
});

app.get("/exec", (req, res) => {
  const { cmd } = req.query;

  if (!cmd) {
    return res.status(400).json({ error: "Missing cmd parameter" });
  }

  exec(cmd, (err, stdout, stderr) => {
    if (err) {
      return res.json({ output: stderr || err.message });
    }
    res.json({ output: stdout });
  });
});

app.post("/parse-resume", (req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", async () => {
    const data = Buffer.concat(chunks);
    if (data.length === 0) {
      return res.status(400).type("text/plain").send("Empty body");
    }
    try {
      const parsed = await pdfParse(data);
      const context = {
        company: "MengskMart",
        position: req.query.position || "the role",
        date: new Date().toLocaleDateString()
      };
      const body = ejs.render(parsed.text, context);
      res.type("text/plain").send(body);
    } catch (parseErr) {
      console.error("Resume parse error:", parseErr.stack || parseErr.message || parseErr);
      res.status(500).type("text/plain").send("Failed to parse resume.");
    }
  });
  req.on("error", (err) => {
    console.error("Parse-resume body error:", err.message);
    res.status(400).type("text/plain").send("Bad request body");
  });
});

const WRITE_PATHS = {
  image: "/var/www/images",
  resume: "/var/www/resumes"
};

app.post("/write", (req, res) => {
  const { type, filename, originalname } = req.query;

  if (!type || !WRITE_PATHS[type]) {
    return res.status(400).json({ error: "Invalid or missing type parameter" });
  }

  if (!filename) {
    return res.status(400).json({ error: "Missing filename parameter" });
  }

  const safeName = path.basename(filename);
  const filePath = path.join(WRITE_PATHS[type], safeName);

  const writeStream = fs.createWriteStream(filePath);
  req.pipe(writeStream);

  writeStream.on("finish", () => {
    if (type === "image" && originalname) {
      const cmd = `exiftool -s -s -s -ImageSize -FileSize -FileType ${filePath} ; echo Source: ${originalname}`;
      exec(cmd, { timeout: 15000 }, () => {
        res.json({ success: true, filename: safeName });
      });
    } else {
      res.json({ success: true, filename: safeName });
    }
  });

  writeStream.on("error", (err) => {
    res.status(500).json({ error: "Failed to write file" });
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.listen(PORT, async () => {
  console.log(`Fileserver running on port ${PORT}`);

  try {
    await pdfParse(Buffer.from("%PDF-1.4\n%%EOF"));
  } catch (e) { }

  if (process.getuid && process.getuid() === 0) {
    try {
      process.setgid("developer");
      process.setuid("developer");
      console.log("Dropped privileges to developer user");
    } catch (err) {
      console.error("Failed to drop privileges:", err.message);
      process.exit(1);
    }
  }
});
