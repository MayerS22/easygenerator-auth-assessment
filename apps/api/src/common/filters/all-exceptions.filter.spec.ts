import { ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

function mockHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'POST', originalUrl: '/api/test', url: '/api/test' }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));

  it('keeps HttpException status and validation messages', () => {
    const { host, status, json } = mockHost();
    filter.catch(new BadRequestException(['a', 'b']), host);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: ['a', 'b'],
        path: '/api/test',
        timestamp: expect.any(String),
      }),
    );
  });

  it('handles HttpExceptions with a plain string response', () => {
    const { host, json } = mockHost();
    filter.catch(new NotFoundException(), host);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
  });

  it('maps Mongo duplicate key errors to 409', () => {
    const { host, status } = mockHost();
    filter.catch(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }), host);
    expect(status).toHaveBeenCalledWith(409);
  });

  it('hides internals of unexpected errors', () => {
    const { host, status, json } = mockHost();
    filter.catch(new Error('secret connection string mongodb://user:pass@host'), host);
    expect(status).toHaveBeenCalledWith(500);
    const body = json.mock.calls[0][0] as { message: string };
    expect(body.message).not.toContain('mongodb://');
  });
});
