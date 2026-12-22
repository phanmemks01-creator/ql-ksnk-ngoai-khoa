// PptxGenJS declares these modules browser-disabled. Normalize the Node scheme
// so webpack applies the package's own browser mappings in the client build.
export default {
  async redirects() { return [{ source: "/da-khoa/:path*", destination: "/ngoai-khoa/:path*", permanent: false }] },
  // XLSX is generated in Node. Keep ExcelJS's optional S3 reader out of the webpack bundle.
  serverExternalPackages: ['exceljs','@jitl/quickjs-singlefile-cjs-release-sync','quickjs-emscripten-core'],
  webpack(config, {isServer, webpack}) {
    if (!isServer) config.plugins.push(new webpack.NormalModuleReplacementPlugin(
      /^node:(fs|https)$/, resource => {
        if (resource.context.includes('pptxgenjs')) resource.request = resource.request.slice(5)
      }
    ))
    return config
  }
}
