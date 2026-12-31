"""Errors the services raise. main.py turns them into HTTP responses."""


class ServiceError(Exception):
    status_code = 500


class DatabaseUnavailable(ServiceError):
    status_code = 503


class NotFound(ServiceError):
    status_code = 404


class BadRequest(ServiceError):
    status_code = 400
