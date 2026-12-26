FROM node:22-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY kit/ ./kit/
COPY src/ ./src/
RUN npm run build

EXPOSE 8080
# node itself, not npm: a child who wakes the server waits 3 seconds less
CMD ["node", "dist/index.js"]
