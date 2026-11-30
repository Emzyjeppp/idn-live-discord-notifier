FROM node:24-alpine

WORKDIR /app

ENV DASHBOARD_HOST=0.0.0.0

COPY package*.json tsconfig.json ./
RUN npm ci

COPY src/ ./src/
COPY config.json ./

RUN npm run build

CMD ["node", "dist/index.js"]
