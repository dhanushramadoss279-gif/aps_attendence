const mongoose = require('mongoose');
const User = require('../models/User');
const { forbidden, notFound, isObjectId, badRequest } = require('../utils/http');

const MANAGERS = ['owner', 'admin'];
const isManager = (user) => MANAGERS.includes(user.role);

async function assignedWorkerIds(engineerId) {
  const workers = await User.find({ role: 'worker', assignedEngineerId: engineerId }).select('_id').lean();
  return workers.map((w) => w._id);
}

/**
 * Mongo filter restricting attendance (by workerId) to what the user may see.
 * Owner/Admin: everything. Engineer: currently assigned workers. Worker: self.
 */
async function attendanceScope(user) {
  if (isManager(user)) return {};
  if (user.role === 'engineer') return { workerId: { $in: await assignedWorkerIds(user._id) } };
  return { workerId: user._id };
}

/** Same restriction for the Users collection (workers list) */
async function workerUserScope(user) {
  if (isManager(user)) return { role: 'worker' };
  if (user.role === 'engineer') return { role: 'worker', assignedEngineerId: user._id };
  return { _id: user._id };
}

/** Throws unless `user` may view the given worker. Returns the worker doc. */
async function getAccessibleWorker(user, workerId) {
  if (!isObjectId(String(workerId))) throw badRequest('Invalid worker id');
  const worker = await User.findOne({ _id: workerId, role: 'worker' }).lean();
  if (!worker) throw notFound('Worker not found');
  if (isManager(user)) return worker;
  if (user.role === 'engineer' && String(worker.assignedEngineerId) === String(user._id)) return worker;
  if (user.role === 'worker' && String(worker._id) === String(user._id)) return worker;
  throw forbidden('You cannot access this worker');
}

/** Combine an optional client-supplied filter with the user's scope safely */
function mergeWorkerFilter(scope, requestedWorkerId) {
  if (!requestedWorkerId) return scope;
  const id = new mongoose.Types.ObjectId(requestedWorkerId);
  if (!scope.workerId) return { workerId: id };
  if (scope.workerId.$in) {
    const allowed = scope.workerId.$in.some((w) => String(w) === String(id));
    return { workerId: allowed ? id : { $in: [] } };
  }
  return String(scope.workerId) === String(id) ? scope : { workerId: { $in: [] } };
}

module.exports = {
  isManager,
  assignedWorkerIds,
  attendanceScope,
  workerUserScope,
  getAccessibleWorker,
  mergeWorkerFilter,
};
