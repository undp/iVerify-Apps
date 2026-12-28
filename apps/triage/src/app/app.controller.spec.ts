import { existsSync } from 'fs';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AuthService } from '@iverify/auth';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { JwtOrApiKeyAuthGuard } from './guards/jwt-or-apikey-auth.guard';

describe('Triage AppController: the website form upload', () => {
  let app: INestApplication;
  let address: string;
  const seen: {
    path?: string;
    size?: number;
    name?: string;
    bytes?: number;
  }[] = [];
  const createItemFromWp = jest.fn(async (_url, _content, files) => {
    for (const file of files) {
      seen.push({
        path: file.path,
        size: file.size,
        name: file.originalname,
        bytes: file.buffer?.length,
      });
      // while the request is handled the file is there to be read
      expect(existsSync(file.path)).toBe(true);
    }
    return { id: 'i1', intakeId: 'INTAKE-1', state: 'new', created: true };
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        { provide: AppService, useValue: { createItemFromWp } },
        { provide: AuthService, useValue: {} },
      ],
    })
      .overrideGuard(JwtOrApiKeyAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    address = (await app.getUrl()).replace('[::1]', 'localhost');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    seen.length = 0;
    createItemFromWp.mockClear();
  });

  const send = (files: { name: string; size: number }[]) => {
    const form = new FormData();
    form.append('content', 'a tip');
    for (const file of files) {
      form.append(
        'files',
        new Blob([Buffer.alloc(file.size, 7)], { type: '' }),
        file.name,
      );
    }
    return fetch(`${address}/submit-story`, { method: 'POST', body: form });
  };

  it('keeps a file of any type on the disk, not in memory, and removes it when the request is over', async () => {
    const response = await send([
      { name: 'archive.zip', size: 3 * 1024 * 1024 },
      { name: 'page.html', size: 1000 },
    ]);
    expect(response.status).toBe(201);
    expect(seen).toHaveLength(2);
    expect(seen.every((file) => file.path && file.bytes === undefined)).toBe(
      true,
    );
    expect(seen[0].size).toBe(3 * 1024 * 1024);
    for (const file of seen)
      expect(existsSync(file.path as string)).toBe(false);
  });

  it('removes the files also when the tip is refused', async () => {
    createItemFromWp.mockRejectedValueOnce(
      Object.assign(new Error('nothing to check'), { status: 400 }),
    );
    const response = await send([{ name: 'a.bin', size: 2000 }]);
    expect(response.status).toBe(400);
    expect(existsSync(seen[0]?.path ?? 'none')).toBe(false);
  });

  it('refuses a sixth file', async () => {
    const response = await send(
      Array.from({ length: 6 }, (_, i) => ({ name: `${i}.txt`, size: 10 })),
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(createItemFromWp).not.toHaveBeenCalled();
  });

  it('refuses a file over 50 MB', async () => {
    const response = await send([
      { name: 'big.mp4', size: 50 * 1024 * 1024 + 1 },
    ]);
    expect(response.status).toBe(413);
    expect(createItemFromWp).not.toHaveBeenCalled();
  });
});
