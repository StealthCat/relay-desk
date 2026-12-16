# Relay Desk

A read-only, self-hosted dashboard for one or more openHop **Repeater** web APIs and **meshtasticd** nodes. It runs on Node.js 24 with no npm dependencies, external fonts, JavaScript CDNs or database.

## Console preview

The screenshots use a fictional repeater and synthetic readings.

![Station overview showing packet counters, separate RX and TX traces, and radio status](docs/screenshots/overview.png)

| System and hardware | First launch |
| --- | --- |
| [![Hardware utilization and trend displays](docs/screenshots/hardware.png)](docs/screenshots/hardware.png) | [![Empty fleet with the Manage repeaters action](docs/screenshots/first-launch.png)](docs/screenshots/first-launch.png) |

## Start with Docker

From the project directory, create your local settings file once. If you already have a `.env` with repeater tokens, add the settings from `.env.example` to that file.

```sh
test -f .env || cp .env.example .env
```

Set `RELAY_DESK_BIND_IP` to an IP assigned to your Docker host and `RELAY_DESK_PORT` to the port you want to publish. For example, if your server’s LAN address is `192.168.1.50`, use:

```dotenv
RELAY_DESK_BIND_IP=192.168.1.50
RELAY_DESK_PORT=8080
```

Start the service, or apply changes after a `git pull`, with:

```sh
docker compose up -d --build
```

To publish on an IPv4 and an IPv6 address together, also set `RELAY_DESK_BIND_IPV6`, for example `RELAY_DESK_BIND_IPV6=fd00::50`, and open **http://[fd00::50]:8080**. Either variable accepts an address of either family.

Open **http://192.168.1.50:8080** for that example. With the default settings, open **http://127.0.0.1:8080**. The dashboard answers to IP addresses and `localhost`. To open it by a host name such as `relay.home.arpa`, list that name in `RELAY_DESK_HOSTNAMES` (comma-separated). Other names are refused, which protects the fleet controls and readings from DNS-rebinding pages. The local `.env` is ignored by Git. An empty inventory opens a blank dashboard. Choose **Manage repeaters** to add the first station. Requires Docker with Compose 2.24 or newer for the optional environment file.

## Behind a reverse proxy

The page loads its scripts, styles and API with relative URLs, so it works at the root of a host name or under a path prefix such as `https://example.org/relay/`. For a path prefix, the proxy must remove the prefix before forwarding, and the dashboard must be opened with the trailing slash. Redirect `/relay` to `/relay/`. Preserve the original Host header and list the public host name in `RELAY_DESK_HOSTNAMES`.

Example for nginx:

```nginx
location = /relay { return 301 /relay/; }
location /relay/ {
    proxy_pass http://127.0.0.1:8080/;
    proxy_set_header Host $http_host;
}
```

## IPv6

The dashboard listens on IPv6 and IPv4 in the container, and both repeater URLs and meshtasticd addresses can be IPv6. Write a repeater URL with brackets, as in `http://[fd00::50]:8000`. A meshtasticd address may be `fd00::60` (port 4403) or `[fd00::60]:4403`. Link-local addresses with a zone, such as `fe80::1%eth0`, are not supported. Use a global or unique local address.

Docker's default network gives the container no IPv6 address, so it cannot reach IPv6-only stations. To enable it, set `RELAY_DESK_IPV6=true` in `.env` and recreate the network with `docker compose down` followed by `docker compose up -d`. This needs IPv6 on the Docker host and Docker Engine 27 or newer. Stations with host names that resolve to both families need no change.

For native installs, `HOST` takes one address or several separated by commas, such as `HOST=192.168.1.50,fd00::50`. `HOST=::` listens on every address of both families.

## Manage repeaters in the browser

Choose **Manage repeaters**, enter a display name, the repeater base URL reachable from the container, and an optional API token. For a meshtasticd node, set **Type** to **meshtasticd (TCP API)** and enter its host and port instead. Select **Add repeater** to switch to it immediately. **Remove** asks for confirmation and removes the station from this dashboard. Removing the last station clears its readings and returns to the empty dashboard.

Compose stores these changes in the named `fleet-data` volume. UI-entered tokens are stored server-side in a restricted-permission JSON file in that volume. Protect volume backups. Anyone with access to the dashboard can manage its fleet. The default port binding is loopback. If using an authenticated reverse proxy, preserve the original Host header and add the proxy's public host name to `RELAY_DESK_HOSTNAMES`. Native installs can set `OPENHOP_DATA` to a writable directory (default `./data` beside the server).

## Configure repeaters with a file

Existing file-based configurations and environment-variable tokens continue to work. Removing a file-configured address from the UI hides it across restarts. The source configuration is preserved.

1. Create an API token in each repeater's authenticated dashboard. Use a token authorized to read the data you want.
2. Replace the empty array in `config/repeaters.json` with your own nodes. Use the base URL reachable **from the container**. The app adds `/api/`. A reverse proxy path prefix is supported. Inside Docker, localhost points to the dashboard container.
3. Put the matching tokens in a file named `.env` beside `compose.yaml`. Limit access to this file to the account running Docker.
4. Run `docker compose up -d --force-recreate` to reload the inventory and credentials.

Example inventory:

```json
[
  {"name":"Home base","url":"http://192.168.1.50:8000","apiKeyEnv":"HOME_REPEATER_KEY"},
  {"name":"Hilltop","url":"https://hilltop.example.org","apiKeyEnv":"HILLTOP_KEY"}
]
```

Example `.env`:

```dotenv
HOME_REPEATER_KEY=replace-with-first-token
HILLTOP_KEY=replace-with-second-token
```

Omit `apiKeyEnv` for endpoints that permit anonymous reads. For remote connections use HTTPS or a trusted VPN. For a private CA, mount its PEM certificate and set `NODE_EXTRA_CA_CERTS` to the container path. The dashboard sends API tokens server-side as `X-API-Key`.

Compose publishes to loopback by default. Binding to a LAN address gives clients on that interface access to the dashboard and its fleet controls. The viewer has no sign-in. To view a remote installation using the default settings, forward the port with `ssh -L 8080:127.0.0.1:8080 user@docker-host`, then open the same local URL. Put authentication and TLS in front of the dashboard if sharing it.

## meshtasticd nodes

A meshtasticd node is read over the Meshtastic client API on TCP port 4403. This is the same interface the Meshtastic apps and CLI use. meshtasticd's optional web server is not needed. Add a node in the browser, or in `config/repeaters.json`:

```json
[
  {"name":"Attic node","type":"meshtasticd","url":"192.168.1.60:4403"}
]
```

The port defaults to 4403 when omitted. The Meshtastic client API has no authentication, so these entries take no token. Anyone who can reach port 4403 can also reconfigure the node. Keep that port on a trusted network or VPN.

| Section | Available information |
| --- | --- |
| Overview | Uptime, packet counters and activity, node identity, noise floor, channel utilization |
| GPS & location | The node's own position, with the same map as for repeaters |
| Radio & RF | LoRa region, preset and settings, channel activity counters, channel names |
| Mesh nodes | Every node in the node database with last heard time, hops, SNR, role, hardware and battery |
| Telemetry & sensors | Device, environment and power metrics the node reports about itself |
| System & hardware | Firmware, hardware model, firmware memory and, when the host metrics module is enabled, Linux host memory, disk and load |
| Configuration | Device, position and LoRa settings and channel names |

How this differs from a repeater:

- The dashboard opens one TCP connection per node when someone views it and closes it after five minutes without a viewer. Each connection downloads the node's configuration and node database once. meshtasticd accepts a limited number of API clients, so a held connection can take a slot from an app.
- Two messages are sent to the node: the configuration request every client must send, and a request for local statistics at most every 30 seconds while a page is open. The statistics request is addressed to the node itself and is answered locally without transmitting. Nothing is written to the node's settings and nothing is sent to the mesh.
- Channel keys, the node's private key and admin keys are never decoded. Module settings, messages and other nodes' telemetry beyond battery level are not shown.


Select a repeater and a section. Overview checks every configured repeater's stats endpoint and shows reachability. Packet activity uses counter differences between successful samples. The chart begins after three samples. It needs both packet counters. Changing nodes, a counter reset, and gaps longer than two minutes do not create artificial packet spikes.

| Section | Available information |
| --- | --- |
| GPS & location | Receiver state, fix validity, stale flag, coordinates, altitude, satellites and detailed diagnostics. The GPS page embeds an interactive OpenStreetMap with a position marker and retains the numeric readings and external map link. Opening this page sends available coordinates to OpenStreetMap. Map tiles require internet access. |
| System & hardware | Host information, hardware utilization, process list, software versions |
| Radio & RF | Radio backend and fabric, radio configuration, noise floor, airtime, CRC and listen-before-talk diagnostics |
| Network & connectivity | Site information, MQTT status, observed links and network fields reported in stats |
| Telemetry & sensors | Full sensor readings from stats, configured sensors and supported sensor types |
| Network & routing | Neighbours, scopes, route types and packet breakdowns |
| Services & plugins | Plugin inventory and state, MQTT, rooms, companion service and web frontends |
| Combined diagnostics | Complete stats payload, hardware, storage, packets and policy counters |
| Configuration | Repeater configuration export with secret inclusion disabled |

Expand API responses to inspect nested fields, arrays, and firmware-specific values. An em dash denotes a missing value. The source count is the number of successful API reads, not a radio health score. A 401/403 indicates a credential or permission issue. A 404 means the route is unavailable at that address. A plugin manager can return 503 while the repeater is otherwise healthy.

The visible page refreshes every 30 seconds. Identical reads share a 15-second cache across clients. The server keeps up to 120 recent stats samples per repeater in memory. There is no background archive. Requests to a repeater use GET only and the upstream resource list is fixed in `catalog.mjs`. meshtasticd nodes are read as described above. Each response has a 5.5-second deadline and 2 MiB maximum size. The dashboard also masks common credential fields. Treat telemetry, configuration and GPS coordinates as private.

## Local development

Run `node server.mjs` from this directory with Node 24.2 or newer. It listens on loopback port 8080. Override with `PORT`, `HOST` (one or more comma-separated addresses), `OPENHOP_CONFIG` or `RELAY_DESK_HOSTNAMES`. For native development with a token file, run `node --env-file=.env server.mjs`. Run the tests with `node --test`.

API references: [Repeater OpenAPI](https://github.com/openhop-dev/openhop_repeater/blob/main/repeater/web/openapi.yaml), [sensors](https://docs.openhop.dev/projects/openhop-repeater/sensors/), [plugin API authentication](https://docs.openhop.dev/projects/openhop-repeater/plugin-administration/).
