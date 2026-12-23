import worker from "../../worker.js";
export default async (req) => worker.fetch(req, process.env);


