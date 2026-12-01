// A local PeerServer for the remote-player tests, run as its own process (its timers would keep a test process
// alive). Prints its port on the first line of output; the tests stop it when they finish.
import { createRequire } from 'node:module';
import { ExpressPeerServer } from 'peer';

const require = createRequire(import.meta.url);
const express = require('express');
const app = express();
const server = app.listen(0, '127.0.0.1', () => console.log(server.address().port));
app.use('/', ExpressPeerServer(server, { path: '/' }));
