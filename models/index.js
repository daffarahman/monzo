import shuttleTransport from './space-shuttle-nasa-transport/index.js';
import bf109 from './messerchmit-bf-109/index.js';
import curtissP40 from './curtiss-p40/index.js';
import sopwithCamel from './sopwith-camel/index.js';
import nissanSkylineR32 from './nissan-skyline-r32/index.js';
import su27 from './su-27/index.js';
import grummanF6f from './grumman-f6f/index.js';

export const models = [shuttleTransport, bf109, curtissP40, sopwithCamel, nissanSkylineR32, su27, grummanF6f];

export function findModel(slug) {
  return models.find((model) => model.slug === slug);
}
