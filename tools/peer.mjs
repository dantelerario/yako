// Server di prova per le partite online: node tools/peer.mjs [porta]
import { PeerServer } from 'peer';
PeerServer({ port: +(process.argv[2] || 9100), host: '127.0.0.1', path: '/' });
console.log('pronto');
