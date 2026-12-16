import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const openApiPath = path.resolve(__dirname, '../../docs/api/openapi.yaml');

interface OpenApiEndpoint {
  method: string;
  path: string;
}

function parseOpenApiEndpoints(yamlText: string): OpenApiEndpoint[] {
  const lines = yamlText.split(/\r?\n/);
  const endpoints: OpenApiEndpoint[] = [];
  let inPaths = false;
  let currentPath: string | null = null;

  for (const line of lines) {
    if (/^paths:\s*$/.test(line)) {
      inPaths = true;
      continue;
    }
    if (inPaths && /^[a-zA-Z0-9_-]+:\s*/.test(line)) {
      break;
    }
    if (!inPaths) {
      continue;
    }

    const pathMatch = line.match(/^ {2}(\/[^:]+):\s*$/);
    if (pathMatch) {
      currentPath = pathMatch[1]!;
      continue;
    }

    const methodMatch = line.match(/^ {4}(get|post|put|patch|delete):\s*$/);
    if (methodMatch && currentPath) {
      endpoints.push({
        method: methodMatch[1]!.toLowerCase(),
        path: currentPath,
      });
    }
  }

  return endpoints;
}

interface ExpressLayer {
  route?: {
    path: string;
    methods: Record<string, boolean>;
  };
  name?: string;
  regexp?: RegExp;
  handle?: {
    stack?: ExpressLayer[];
  };
}

function extractExpressPrefix(regexp: RegExp | undefined): string {
  if (!regexp) {
    return '';
  }
  const src = regexp.source;
  // Convert Express layer regexp like "^\\/api\\/v1\\/auth\\/?(?=\\/|$)" to "/api/v1/auth"
  const cleaned = src
    .replace(/^\^/, '')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
    .replace(/\(\?=\\\/\|\$\)$/, '')
    .replace(/\\\//g, '/');
  return cleaned === '/' ? '' : cleaned;
}

function collectExpressRoutes(
  stack: ExpressLayer[],
  prefix = '',
): Array<{ method: string; path: string }> {
  const routes: Array<{ method: string; path: string }> = [];

  for (const layer of stack) {
    if (layer.route) {
      const fullPath = `${prefix}${layer.route.path === '/' && prefix ? '' : layer.route.path}`;
      const normalized = fullPath.replace(/\/+/g, '/');
      for (const [method, enabled] of Object.entries(layer.route.methods)) {
        if (enabled) {
          routes.push({ method: method.toLowerCase(), path: normalized });
        }
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      const subPrefix = `${prefix}${extractExpressPrefix(layer.regexp)}`;
      routes.push(...collectExpressRoutes(layer.handle.stack, subPrefix));
    }
  }

  return routes;
}

function toExpressPath(openApiPath: string): string {
  return `/api/v1${openApiPath.replace(/\{([^}]+)\}/g, ':$1')}`;
}

describe('OpenAPI contract completeness, CORS, web cookies, and LAN binding', () => {
  it('registers every single endpoint defined in docs/api/openapi.yaml', () => {
    const yamlText = fs.readFileSync(openApiPath, 'utf8');
    const specEndpoints = parseOpenApiEndpoints(yamlText);
    expect(specEndpoints.length).toBeGreaterThanOrEqual(45);

    const appInternal = app as unknown as { _router?: { stack?: ExpressLayer[] } };
    const expressRoutes = collectExpressRoutes(appInternal._router?.stack ?? []);

    const missing = specEndpoints.filter((ep) => {
      const expectedPath = toExpressPath(ep.path);
      return !expressRoutes.some(
        (r) => r.method === ep.method && r.path === expectedPath,
      );
    });

    expect(missing).toEqual([]);
  });

  it('supports CORS with credentials for http://localhost:5173 and httpOnly web refresh cookies', async () => {
    const preflight = await request(app)
      .options('/api/v1/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');

    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:5173')
      .set('X-Client', 'web')
      .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(loginRes.headers['access-control-allow-credentials']).toBe('true');

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('SameSite=Lax');

    const refreshRes = await agent
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('X-Client', 'web')
      .send({});
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTypeOf('string');
  });

  it('accepts requests when bound to 0.0.0.0 for LAN mobile access', async () => {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '0.0.0.0', () => resolve());
    });

    try {
      const addr = server.address();
      expect(addr).not.toBeNull();
      expect(typeof addr).toBe('object');
      const port = (addr as { port: number }).port;

      const healthRes = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
      expect(healthRes.status).toBe(200);
      const healthBody = (await healthRes.json()) as { data: { status: string } };
      expect(healthBody.data.status).toBe('ok');

      const loginRes = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client': 'mobile',
        },
        body: JSON.stringify({
          identifier: 'staff@smartinventory.local',
          password: 'Staff@1234',
        }),
      });
      expect(loginRes.status).toBe(200);
      const loginBody = (await loginRes.json()) as {
        data: { accessToken: string; refreshToken?: string };
      };
      expect(loginBody.data.accessToken).toBeTypeOf('string');
      expect(loginBody.data.refreshToken).toMatch(/^rt_/);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('keeps backend/openapi.yaml identical to docs/api/openapi.yaml for serverless bundling', () => {
    const docsYaml = fs.readFileSync(openApiPath, 'utf8');
    const backendYaml = fs.readFileSync(path.resolve(__dirname, '../openapi.yaml'), 'utf8');
    expect(backendYaml).toBe(docsYaml);
  });
});
