FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY forge-app/package.json forge-app/package.json
COPY forge-app/static/dashboard/package.json forge-app/static/dashboard/package.json
COPY remote-agent/package.json remote-agent/package.json
RUN npm ci
COPY forge-app/src forge-app/src
COPY remote-agent/src remote-agent/src
RUN npm run build -w @contextpilot/remote

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/forge-app/package.json forge-app/package.json
COPY --from=build /app/forge-app/static/dashboard/package.json forge-app/static/dashboard/package.json
COPY --from=build /app/remote-agent/package.json remote-agent/package.json
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/remote-agent/dist remote-agent/dist
USER node
EXPOSE 8787
CMD ["node", "remote-agent/dist/index.js"]
