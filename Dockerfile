# syntax=docker/dockerfile:1

FROM node:20-alpine AS builder
WORKDIR /app

ARG VITE_API_BASE_URL=/api/v1
ARG VITE_PUBLIC_SITE_URL=https://kdrsoftwares.in
ARG VITE_ADMIN_DOMAIN=admin.kdrsoftwares.in

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_PUBLIC_SITE_URL=$VITE_PUBLIC_SITE_URL
ENV VITE_ADMIN_DOMAIN=$VITE_ADMIN_DOMAIN

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run lint && npm run build && npm test

FROM nginx:1.27-alpine AS runtime
ENV API_UPSTREAM=http://backend:8000

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
