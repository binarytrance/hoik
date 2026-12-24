// The products electricians can pick from. Edit freely: add, remove or rename lines.
// p(name, unit, sizes, colours) - the unit is what gets chosen first; it can be changed on screen.
const p = (name, unit = 'pieces', sizes = [], colours = []) => ({ name, unit, sizes, colours });

const WIRE = ['1 sq mm', '1.5 sq mm', '2.5 sq mm', '4 sq mm', '6 sq mm', '10 sq mm'];
const WIRE_COLOURS = ['Red', 'Yellow', 'Blue', 'Black', 'Green'];
const PIPE = ['20 mm', '25 mm', '32 mm'];
const MODULES = ['1 module', '2 module', '3 module', '4 module', '6 module', '8 module', '12 module'];
const LIGHT = ['Warm white', 'Natural white', 'Cool white'];

export const CATALOGUE = [
  { type: 'Wires', icon: 'wire', products: [
    p('House wire', 'metres', WIRE, WIRE_COLOURS),
    p('Earth wire', 'metres', ['1 sq mm', '1.5 sq mm', '2.5 sq mm', '4 sq mm'], ['Green']),
    p('Main supply cable', 'metres', ['6 sq mm', '10 sq mm', '16 sq mm', '25 sq mm']),
    p('Flexible cable, 3 core', 'metres', ['0.75 sq mm', '1 sq mm', '1.5 sq mm', '2.5 sq mm']),
    p('TV cable', 'metres'),
    p('Internet cable (Cat 6)', 'metres'),
  ] },
  { type: 'Switches', icon: 'switch', products: [
    p('Switch, one way', 'pieces', ['6 A', '10 A', '16 A', '20 A']),
    p('Switch, two way', 'pieces', ['6 A', '10 A', '16 A']),
    p('Bell push', 'pieces'),
    p('Fan regulator', 'pieces'),
    p('Light dimmer', 'pieces'),
    p('AC / geyser switch', 'pieces', ['20 A', '25 A', '32 A']),
  ] },
  { type: 'Sockets', icon: 'socket', products: [
    p('Socket', 'pieces', ['6 A', '16 A', '6 A / 16 A combined']),
    p('USB charging socket', 'pieces'),
    p('TV socket', 'pieces'),
    p('Internet socket', 'pieces'),
    p('Telephone socket', 'pieces'),
  ] },
  { type: 'Plates and boxes', icon: 'plate', products: [
    p('Switch plate with frame', 'pieces', MODULES),
    p('Metal wall box', 'pieces', MODULES),
    p('Plastic surface box', 'pieces', MODULES),
    p('Blank cover', 'pieces', ['1 module', '2 module']),
    p('Junction box', 'pieces', ['1 way', '2 way', '3 way', '4 way']),
    p('Fan box', 'pieces'),
  ] },
  { type: 'Pipes', icon: 'pipe', products: [
    p('PVC pipe', 'metres', PIPE),
    p('Flexible pipe', 'metres', PIPE),
    p('Pipe bend', 'pieces', PIPE),
    p('Pipe joiner', 'pieces', PIPE),
    p('Pipe clip', 'pieces', PIPE),
    p('Surface wiring channel', 'metres', ['16 mm', '25 mm', '40 mm']),
  ] },
  { type: 'Fuse box and safety', icon: 'breaker', products: [
    p('MCB, single pole', 'pieces', ['6 A', '10 A', '16 A', '20 A', '25 A', '32 A']),
    p('MCB, double pole', 'pieces', ['16 A', '20 A', '32 A', '40 A', '63 A']),
    p('RCCB (shock protection)', 'pieces', ['25 A', '40 A', '63 A']),
    p('Distribution board', 'pieces', ['4 way', '6 way', '8 way', '12 way', '16 way']),
    p('Main switch', 'pieces', ['32 A', '40 A', '63 A', '100 A']),
    p('Surge protector', 'pieces'),
  ] },
  { type: 'Lights', icon: 'light', products: [
    p('LED bulb', 'pieces', ['5 W', '7 W', '9 W', '12 W', '15 W'], LIGHT),
    p('Ceiling light, recessed', 'pieces', ['6 W', '9 W', '12 W', '15 W', '18 W'], LIGHT),
    p('Tube light', 'pieces', ['2 feet', '4 feet'], LIGHT),
    p('LED strip', 'metres', [], LIGHT),
    p('Bulb holder', 'pieces'),
    p('Wall light', 'pieces'),
    p('Outdoor light', 'pieces', ['10 W', '20 W', '30 W', '50 W']),
  ] },
  { type: 'Fans', icon: 'fan', products: [
    p('Ceiling fan', 'pieces', ['900 mm', '1200 mm', '1400 mm']),
    p('Exhaust fan', 'pieces', ['150 mm', '200 mm', '250 mm']),
    p('Wall fan', 'pieces', ['300 mm', '400 mm']),
    p('Fan hook', 'pieces'),
  ] },
  { type: 'Earthing', icon: 'earth', products: [
    p('Earthing rod', 'pieces', ['1 metre', '2 metre', '3 metre']),
    p('Earthing plate', 'pieces'),
    p('Earthing powder', 'kg'),
    p('Copper strip', 'kg'),
    p('Earth pit cover', 'pieces'),
  ] },
  { type: 'Small items', icon: 'screw', products: [
    p('Insulation tape', 'rolls', [], ['Black', 'Red', 'Yellow', 'Blue', 'Green']),
    p('Screws', 'boxes', ['25 mm', '35 mm', '50 mm']),
    p('Wall plugs', 'packets'),
    p('Cable ties', 'packets', ['100 mm', '200 mm', '300 mm']),
    p('Wire connectors', 'pieces'),
    p('Plug top', 'pieces', ['6 A', '16 A']),
    p('Nails', 'kg'),
  ] },
];

export const UNITS = ['pieces', 'metres', 'kg', 'coils', 'rolls', 'boxes', 'packets', 'sets', 'feet'];
export const WHOLE_UNITS = ['pieces', 'coils', 'rolls', 'boxes', 'packets', 'sets', 'pairs'];
const ONE = { pieces: 'piece', metres: 'metre', coils: 'coil', rolls: 'roll', boxes: 'box', packets: 'packet', sets: 'set', pairs: 'pair', feet: 'foot' };
export const amount = (qty, unit) => `${qty} ${qty === 1 ? ONE[unit] ?? unit : unit}`;

export const ROOMS = ['Whole house', 'Hall', 'Kitchen', 'Bedroom', 'Bathroom', 'Balcony', 'Outside'];
