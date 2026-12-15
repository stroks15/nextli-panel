/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdfjs-dist se carga solo en el navegador (lectura de la nota de remisión).
  serverExternalPackages: ["pdfjs-dist"],
};

export default nextConfig;
