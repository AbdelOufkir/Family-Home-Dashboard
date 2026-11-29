import express, { type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { trackChanges } from "./lib/revision";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ credentials: true, origin: false }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/api", trackChanges, router);
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const status = err.status >= 400 && err.status < 600 ? err.status : (err.name === "ZodError" ? 400 : 500);
  req.log[status >= 500 ? "error" : "warn"]({ err }, "Request failed");
  res.status(status).json({ error: err.expose ? err.message : status === 413 ? "Calendar file is too large." : status === 400 ? "Invalid request. Check the configuration values." : "The request could not be completed. Please try again." });
};
app.use(errorHandler);

export default app;
