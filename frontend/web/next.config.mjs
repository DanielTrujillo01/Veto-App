/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  /**
   * El navegador llama a /api en el mismo dominio de Vercel. Next reenvía la
   * petición a Render, por lo que las cookies de sesión y de Google dejan de
   * depender de la política de cookies de terceros del navegador.
   */
  async rewrites() {
    const api = process.env.API_PROXY_URL ?? 'http://localhost:3001/api';
    return {
      afterFiles: [
        {
          source: '/api/:path*',
          destination: `${api}/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
