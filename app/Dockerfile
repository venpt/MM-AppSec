FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npx tailwindcss -i ./public/css/input.css -o ./public/css/styles.css --minify
RUN npm run minify:js

EXPOSE 3000

CMD ["npm", "start"]
