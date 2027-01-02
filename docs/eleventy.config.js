export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy('src/public');
  eleventyConfig.addPassthroughCopy('src/CNAME');
  eleventyConfig.addWatchTarget('../examples/manifest.json');

  return {
    dir: {
      input: 'src',
      output: '_site',
      includes: '_includes',
    },
  };
}
