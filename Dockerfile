FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY dist ./dist
COPY public ./public
COPY data ./data

EXPOSE 3001

CMD ["node", "dist/index.js"]
