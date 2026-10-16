import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from './home-page';

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <HomePage />
    </QueryClientProvider>,
  );

const respondWith = (body: unknown, status = 200) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

describe('HomePage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the API health once the query answers', async () => {
    const fetchMock = respondWith({
      data: { health: { status: 'ok', database: 'up' } },
    });

    renderPage();

    expect(
      await screen.findByText('API: ok, database: up'),
    ).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/graphql');
    expect(JSON.parse(String(init?.body)).query).toContain('query Health');
  });

  it('says so when the API cannot be reached', async () => {
    respondWith({ errors: [{ message: 'Service unavailable' }] }, 503);

    renderPage();

    expect(
      await screen.findByText('The API cannot be reached.'),
    ).toBeInTheDocument();
  });
});
