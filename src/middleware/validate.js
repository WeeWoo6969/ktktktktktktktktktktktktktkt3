function validate(schemas) {
  return (req, res, next) => {
    for (const key of ["params", "query", "body"]) {
      if (!schemas[key]) continue;

      const { value, error } = schemas[key].validate(req[key] || {}, {
        abortEarly: false,
        stripUnknown: true,
      });

      if (error) {
        return res.status(400).json({
          error: "Ошибка валидации",
          details: error.details.map((d) => d.message),
        });
      }

      req[key] = value;
    }

    next();
  };
}

module.exports = validate;
