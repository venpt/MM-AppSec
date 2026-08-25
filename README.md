### MengskMart

A vulnerable e-commerce web app built to function as an application security training ground. It mirrors a real online store with customer accounts, seller and admin dashboards, product catalog, cart/checkout, blog, support chat, and file uploads.

Under the hood it hides a set of web vulnerabilities to find which can range from straight forward reflected XSS, all the way up to multi-step exploit chains like postMessage type confusion that escalates into 2-click session hijacking, or stored client-side path traversals leveraging state changing functionality in the application.

Tech stack: Node, Express, EJS, PostgreSQL, Docker Compose (app + DB + sandboxed file server).

#### Setup
```bash
git clone https://github.com/venpt/MM-AppSec.git
cd MM-AppSec
docker compose up --build

browser: http://localhost
```

#### Solutions / List of Vulnerabilities
An overview of all the vulnerabilities, including their respective reproduction flows, can be found in the solution folder. Note that this file was primarily created for myself as the application grew, so the level of detail and quality may vary. =)

Enjoy~
