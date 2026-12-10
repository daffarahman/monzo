import shuttleTransport from './space-shuttle-nasa-transport/index.js';
import bf109 from './messerchmit-bf-109/index.js';

export const models = [shuttleTransport, bf109];

export function findModel(slug) {
  return models.find((model) => model.slug === slug);
}
