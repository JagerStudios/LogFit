import { registerRootComponent } from 'expo';

import App from './App';
// Walk recording runs as a background task: it must be defined before anything mounts.
import './src/lib/walkTask';
// So is the friend check (WorkManager may start the app headless just to run it).
import './src/lib/friendNotify';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
