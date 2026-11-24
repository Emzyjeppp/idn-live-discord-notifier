FROM node:20-alpine

WORKDIR /app

COPY package*.json tsconfig.json ./
RUN npm install

COPY src/ ./src/
COPY config.json ./

RUN npm run build

CMD ["npm", "start"]
