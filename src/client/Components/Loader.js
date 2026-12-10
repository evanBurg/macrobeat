import * as ReactLoaders from "react-loaders";

// react-loaders is CJS with a nested default export; unwrap it whichever way the bundler interops it.
const mod = ReactLoaders.default ?? ReactLoaders;
const Loader = mod.Loader ?? mod.default ?? mod;

export default Loader;
