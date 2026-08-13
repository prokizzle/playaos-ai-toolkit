import { describe, it, expect, vi, afterEach } from "vitest";

const { mockOrg, mockMembers, mockApplications, mockDues, mockShifts, mockSetup, mockAuth, mockReports } =
  vi.hoisted(() => ({
    mockOrg: vi.fn(),
    mockMembers: vi.fn(),
    mockApplications: vi.fn(),
    mockDues: vi.fn(),
    mockShifts: vi.fn(),
    mockSetup: vi.fn(),
    mockAuth: vi.fn(),
    mockReports: vi.fn(),
  }));

vi.mock("./commands/org.js", () => ({ orgCommand: mockOrg }));
vi.mock("./commands/members.js", () => ({ membersCommand: mockMembers }));
vi.mock("./commands/applications.js", () => ({ applicationsCommand: mockApplications }));
vi.mock("./commands/dues.js", () => ({ duesCommand: mockDues }));
vi.mock("./commands/shifts.js", () => ({ shiftsCommand: mockShifts }));
vi.mock("./commands/setup.js", () => ({ setupCommand: mockSetup }));
vi.mock("./commands/auth.js", () => ({ authCommand: mockAuth }));
vi.mock("./commands/reports.js", () => ({ reportsCommand: mockReports }));

let stdout = "";
let stderr = "";
vi.stubGlobal("process", {
  ...process,
  argv: ["node", "playaos"],
  stdout: {
    write: (s: string) => {
      stdout += s;
    },
  },
  stderr: {
    write: (s: string) => {
      stderr += s;
    },
  },
  exit: (code: number) => {
    throw new Error(`exit:${code}`);
  },
});

import { route } from "./index.js";

afterEach(() => {
  stdout = "";
  stderr = "";
});

describe("router", () => {
  it("routes org to orgCommand", async () => {
    mockOrg.mockResolvedValueOnce(undefined);
    await route(["org", "get"]);
    expect(mockOrg).toHaveBeenCalledWith(["get"]);
  });

  it("routes members to membersCommand", async () => {
    mockMembers.mockResolvedValueOnce(undefined);
    await route(["members", "list", "--status", "active"]);
    expect(mockMembers).toHaveBeenCalledWith(["list", "--status", "active"]);
  });

  it("routes applications to applicationsCommand", async () => {
    mockApplications.mockResolvedValueOnce(undefined);
    await route(["applications", "list"]);
    expect(mockApplications).toHaveBeenCalledWith(["list"]);
  });

  it("routes dues to duesCommand", async () => {
    mockDues.mockResolvedValueOnce(undefined);
    await route(["dues", "list"]);
    expect(mockDues).toHaveBeenCalledWith(["list"]);
  });

  it("routes shifts to shiftsCommand", async () => {
    mockShifts.mockResolvedValueOnce(undefined);
    await route(["shifts", "list"]);
    expect(mockShifts).toHaveBeenCalledWith(["list"]);
  });

  it("routes setup to setupCommand", async () => {
    mockSetup.mockResolvedValueOnce(undefined);
    await route(["setup", "--open"]);
    expect(mockSetup).toHaveBeenCalledWith(["--open"]);
  });

  it("routes auth to authCommand", async () => {
    mockAuth.mockResolvedValueOnce(undefined);
    await route(["auth", "test"]);
    expect(mockAuth).toHaveBeenCalledWith(["test"]);
  });

  it("routes reports to reportsCommand", async () => {
    mockReports.mockResolvedValueOnce(undefined);
    await route(["reports", "summary", "--year", "2025"]);
    expect(mockReports).toHaveBeenCalledWith(["summary", "--year", "2025"]);
  });

  it("prints usage on help", async () => {
    await route(["help"]);
    expect(stdout).toContain("playaos <command>");
  });

  it("exits 2 on an unknown command", async () => {
    await expect(route(["bogus"])).rejects.toThrow("exit:2");
  });

  it("exits 2 with no args", async () => {
    await expect(route([])).rejects.toThrow("exit:2");
  });
});
