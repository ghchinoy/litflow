export declare const REQUIRED_IMPORTMAP_PACKAGES: readonly string[];

export declare function stripVersionRange(
  rawVersion: unknown,
  pkgName: string,
): string;

export declare function parseLockfileDependencyVersions(
  lockfileText: string,
  xyflowVersion?: string,
): Record<string, string>;

export declare function buildImportMap(
  packageJson: {dependencies?: Record<string, unknown>},
  options?: {lockfileText?: string},
): Record<string, string>;

export declare function getImportMap(rootDir?: string): Record<string, string>;
