# Hoik

A homeowner makes a list and sends one link. The electrician opens it, with no sign-up, and fills in
what to buy. The homeowner gets a shopping list to tick off, print or send to the shop.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm start
```

Open the **"On phones"** address it prints, on the computer and on any phone on the same Wi-Fi.
To load a finished example list, run `npm run sample` in a second terminal.

## Showing it to the client

1. Before the meeting: `npm start`, `npm run sample`, and open the app once on your phone over the meeting Wi-Fi.
2. Open the app on the computer, name a house and tap **Make the link**.
3. Hand the client your phone, or let them scan the QR code. They are now the electrician.
4. Have them add a product. It appears on the computer within a few seconds.
5. Tap **Finished? Send the list** on the phone. The computer now shows tick boxes and shop totals.

If a phone cannot open the link, the Wi-Fi is probably blocking devices from each other (common on guest
Wi-Fi), or the computer's firewall is. Use a phone hotspot instead.

## Put it online

Any host that runs a Dockerfile and offers a permanent disk works. Mount the disk at `/data`; without it,
lists are lost on every update. Example with Railway, from this folder:

```bash
npx @railway/cli login
npx @railway/cli init --name electrician-list
npx @railway/cli add --service electrician-list
npx @railway/cli status   # shows the three IDs for the next line
npx @railway/cli volume --project PROJECT_ID --environment ENVIRONMENT_ID --service SERVICE_ID add --mount-path /data
npx @railway/cli up . --path-as-root --service electrician-list
npx @railway/cli domain --service electrician-list --port 8080
```

It is live at https://hoik.up.railway.app. To publish a change, run only the `up` line.
To add an example list there: `APP_URL=https://hoik.up.railway.app npm run sample`

## Good to know

- When run on a computer, links work only on the same Wi-Fi while the app is running. Use the online version for
  links that work anywhere.
- Anyone with a link can open that list. The electrician's link cannot open the homeowner's page.
- Lists are kept in `data/lists.db`. Stop the app and delete the `data` folder to start clean.
- Products, sizes and rooms are in `public/catalogue.js`. Check them with an electrician before real use.
- English, Hindi and Odia text is in `public/i18n.js`. If you add a product to the catalogue, add its translations
  there too; `npm test` fails if one is missing. Anything people type themselves is shown exactly as typed.
- `npm test` checks saving, retries, quantities, sending and restarts.
