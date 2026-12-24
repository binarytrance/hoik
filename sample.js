// Fills a ready-made list so there is something to show straight away. Run while the app is running.
import { randomBytes } from 'node:crypto';

const base = process.env.APP_URL ?? `http://localhost:${process.env.PORT || 4321}`;
const id = () => randomBytes(16).toString('hex');
const call = async (method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
};

const PRODUCTS = [
  ['Wires', 'House wire', '2.5 sq mm', 'Red', 90, 'metres', 'Whole house', ''],
  ['Wires', 'House wire', '1.5 sq mm', 'Blue', 180, 'metres', 'Whole house', ''],
  ['Switches', 'Switch, one way', '6 A', '', 6, 'pieces', 'Hall', 'White'],
  ['Switches', 'Switch, one way', '6 A', '', 4, 'pieces', 'Kitchen', 'White'],
  ['Sockets', 'Socket', '16 A', '', 3, 'pieces', 'Kitchen', 'For fridge, oven and microwave'],
  ['Fuse box and safety', 'Distribution board', '8 way', '', 1, 'pieces', '', ''],
  ['Fuse box and safety', 'MCB, single pole', '16 A', '', 6, 'pieces', '', ''],
  ['Lights', 'Ceiling light, recessed', '12 W', 'Warm white', 8, 'pieces', 'Hall', ''],
  ['Fans', 'Ceiling fan', '1200 mm', '', 3, 'pieces', 'Bedroom', ''],
  ['Earthing', 'Earthing powder', '', '', 12.5, 'kg', 'Outside', ''],
];

try {
  const { ownerToken } = await call('POST', '/jobs', { requestId: id(), name: 'Sample house', address: '12 Garden Road', note: '3 bedrooms, new wiring everywhere' });
  const { shareLink, ownerLink } = await call('GET', `/my/${ownerToken}`);
  const list = `/list/${shareLink.split('/').pop()}`;
  for (const [type, product, size, colour, qty, unit, room, note] of PRODUCTS) {
    await call('PUT', `${list}/items/${id()}`, { type, product, size, colour, qty, unit, room, note });
  }
  await call('POST', `${list}/send`, { name: 'Ravi' });
  console.log(`\nSample list is ready.\n\n  Homeowner:    ${ownerLink}\n  Electrician:  ${shareLink}\n`);
} catch (err) {
  console.error(`Could not make the sample: ${err.message}. Is the app running? (npm start)`);
  process.exit(1);
}
