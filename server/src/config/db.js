const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

// Some Windows/ISP setups leave Node with a DNS resolver that refuses SRV lookups,
// which breaks mongodb+srv:// URIs. DNS_SERVERS lets you point Node at working servers.
function applyDnsServers(servers = env.dnsServers) {
  if (!servers.length) return;
  require('dns').setServers(servers);
  console.log(`Using DNS servers: ${servers.join(', ')}`);
}

async function connectDB(uri = env.mongoUri) {
  applyDnsServers();
  await mongoose.connect(uri, { autoIndex: true });
  // Make sure unique indexes exist before accepting writes
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}

module.exports = { connectDB, applyDnsServers };
