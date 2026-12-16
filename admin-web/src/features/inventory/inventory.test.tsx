import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, SheetContent } from '../../components/ui';
import { AppProviders } from '../../app/providers';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { encodeCode128B } from './barcode-svg';
import { InventoryPage } from './InventoryPage';
import { ItemFormSheet } from './ItemFormSheet';

const ADMIN_CONTEXT: AuthContextValue = {
  user: {
    id: 'u-1',
    name: 'Admin',
    email: 'admin@smartinventory.local',
    role: 'ADMIN',
    status: 'ACTIVE',
    mustChangePassword: false,
    twoFactorEnabled: false,
    theme: 'CLASSIC',
    permissions: {
      viewCost: true,
      editItems: true,
      createTransfers: true,
      exportData: true,
      printLabels: true,
      approveSmallAdjustments: true,
      approvalLimitQty: 100,
    },
    locationIds: [],
  },
  status: 'authenticated',
  mustChangePassword: false,
  login: vi.fn(),
  changePassword: vi.fn(),
  updatePreferences: vi.fn(),
  logout: vi.fn(),
};

describe('InventoryPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders inventory items with stock levels and opens detail sheet on row click', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/items')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '77777777-7777-4777-8777-777777777771',
                sku: 'SKU-001',
                name: 'Cordless Drill 18V',
                barcode: '8901234567890',
                categoryId: '44444444-4444-4444-8444-444444444441',
                brandId: '55555555-5555-4555-8555-555555555551',
                unitId: '66666666-6666-4666-8666-666666666661',
                sellingPrice: '1250.50',
                archived: false,
              },
            ],
            meta: { page: 1, limit: 50, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/stock')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                itemId: '77777777-7777-4777-8777-777777777771',
                itemName: 'Cordless Drill 18V',
                sku: 'SKU-001',
                locationId: '22222222-2222-4222-8222-222222222221',
                onHand: 25,
                reserved: 2,
                available: 23,
                damaged: 0,
                inTransit: 5,
                reorderLevel: 10,
                health: 'HEALTHY',
              },
            ],
            meta: { page: 1, limit: 100, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/categories')) {
        return new Response(
          JSON.stringify({
            data: [
              { id: '44444444-4444-4444-8444-444444444441', name: 'Power Tools' },
            ],
            meta: { page: 1, limit: 100, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/units')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '66666666-6666-4666-8666-666666666661',
                name: 'Piece',
                symbol: 'pcs',
              },
            ],
            meta: { page: 1, limit: 100, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter>
        <AppProviders skipInitialRefresh>
          <InventoryPage />
        </AppProviders>
      </MemoryRouter>,
    );

    const itemCell = await screen.findByText('Cordless Drill 18V');
    expect(itemCell).toBeInTheDocument();
    expect(screen.getByText('SKU-001')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Power Tools' })).toBeInTheDocument();

    fireEvent.click(itemCell);
    expect(await screen.findByText('Total On-Hand')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Stock by Location' })).toBeInTheDocument();
  });

  it('previews CSV row errors and commits valid CSV import', async () => {
    let previewCount = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/items/import/preview')) {
        previewCount += 1;
        if (previewCount === 1) {
          return new Response(
            JSON.stringify({
              data: {
                totalRows: 2,
                validCount: 1,
                errorCount: 1,
                validRows: [
                  {
                    row: 2,
                    sku: 'SKU-101',
                    name: 'Helmet',
                    categoryId: '44444444-4444-4444-8444-444444444441',
                    categoryName: 'Safety',
                    unitId: '66666666-6666-4666-8666-666666666661',
                    unitSymbol: 'pcs',
                    sellingPrice: '29.99',
                  },
                ],
                errors: [
                  {
                    row: 3,
                    sku: 'SKU-102',
                    field: 'category',
                    message: 'Unknown category "BadCat"',
                  },
                ],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            data: {
              totalRows: 1,
              validCount: 1,
              errorCount: 0,
              validRows: [
                {
                  row: 2,
                  sku: 'SKU-101',
                  name: 'Helmet',
                  categoryId: '44444444-4444-4444-8444-444444444441',
                  categoryName: 'Safety',
                  unitId: '66666666-6666-4666-8666-666666666661',
                  unitSymbol: 'pcs',
                  sellingPrice: '29.99',
                },
              ],
              errors: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/items/import') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            data: {
              createdCount: 1,
              items: [
                {
                  id: '77777777-7777-4777-8777-777777777799',
                  sku: 'SKU-101',
                  name: 'Helmet',
                  categoryId: '44444444-4444-4444-8444-444444444441',
                  unitId: '66666666-6666-4666-8666-666666666661',
                  sellingPrice: '29.99',
                  archived: false,
                },
              ],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter>
        <AppProviders skipInitialRefresh>
          <AuthContext.Provider value={ADMIN_CONTEXT}>
            <InventoryPage />
          </AuthContext.Provider>
        </AppProviders>
      </MemoryRouter>,
    );

    const importBtn = await screen.findByRole('button', { name: /Import CSV/i });
    fireEvent.click(importBtn);

    const textarea = await screen.findByLabelText(/CSV Content/i);
    fireEvent.change(textarea, {
      target: { value: 'sku,name,category,unit\nSKU-101,Helmet,Safety,pcs\nSKU-102,Bad,BadCat,pcs' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Preview CSV/i }));

    expect(await screen.findByText('Unknown category "BadCat"')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import 1 Items/i })).toBeDisabled();

    fireEvent.change(textarea, {
      target: { value: 'sku,name,category,unit\nSKU-101,Helmet,Safety,pcs' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Preview CSV/i }));

    const commitBtn = await screen.findByRole('button', { name: /Import 1 Items/i });
    await waitFor(() => expect(commitBtn).not.toBeDisabled());
    fireEvent.click(commitBtn);

    expect(await screen.findByText('Imported 1 items.')).toBeInTheDocument();
  });

  it('encodes Code-128B barcodes and supports printing labels & generating missing barcodes', async () => {
    const encoded = encodeCode128B('SKU-001');
    expect(encoded.bars.length).toBeGreaterThan(20);
    expect(encoded.text).toBe('SKU-001');

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/items/') && url.includes('/barcode') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            data: {
              id: '77777777-7777-4777-8777-777777777772',
              sku: 'SKU-NOBC',
              name: 'Plain Gloves',
              barcode: '2012345678901',
              categoryId: '44444444-4444-4444-8444-444444444441',
              unitId: '66666666-6666-4666-8666-666666666661',
              sellingPrice: '9.50',
              archived: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/items')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: '77777777-7777-4777-8777-777777777772',
                sku: 'SKU-NOBC',
                name: 'Plain Gloves',
                categoryId: '44444444-4444-4444-8444-444444444441',
                unitId: '66666666-6666-4666-8666-666666666661',
                sellingPrice: '9.50',
                archived: false,
              },
            ],
            meta: { page: 1, limit: 50, total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter>
        <AppProviders skipInitialRefresh>
          <AuthContext.Provider value={ADMIN_CONTEXT}>
            <InventoryPage />
          </AuthContext.Provider>
        </AppProviders>
      </MemoryRouter>,
    );

    const checkbox = await screen.findByLabelText(/Select Plain Gloves for label printing/i);
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /Print Labels \(1\)/i }));

    expect(await screen.findByText('Print Barcode Labels')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Barcode SKU-NOBC' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Copies per item/i), { target: { value: '2' } });
    expect(screen.getAllByRole('img', { name: 'Barcode SKU-NOBC' })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /Generate for SKU-NOBC/i }));
    expect(await screen.findAllByRole('img', { name: 'Barcode 2012345678901' })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /^Print Labels$/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it('validates ItemFormSheet prices, reorder rules (min <= reorder <= max), numeric sanitization, and selling < cost warning', async () => {
    const onClose = vi.fn();
    let postedItemBody: Record<string, unknown> | null = null;
    let postedRulesBody: Record<string, unknown> | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/items') && init?.method === 'POST') {
        postedItemBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            data: {
              id: '77777777-7777-4777-8777-777777777799',
              sku: postedItemBody.sku,
              name: postedItemBody.name,
              categoryId: postedItemBody.categoryId,
              unitId: postedItemBody.unitId,
              costPrice: postedItemBody.costPrice,
              sellingPrice: postedItemBody.sellingPrice,
              archived: false,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/reorder-rules') && init?.method === 'PUT') {
        postedRulesBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({ data: postedRulesBody.rules }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { page: 1, limit: 100, total: 0 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter>
        <AppProviders skipInitialRefresh>
          <AuthContext.Provider value={ADMIN_CONTEXT}>
            <Dialog open>
              <SheetContent>
                <ItemFormSheet
                  item={null}
                  categories={[{ id: '44444444-4444-4444-8444-444444444441', name: 'Power Tools' }]}
                  brands={[]}
                  units={[{ id: '66666666-6666-4666-8666-666666666661', name: 'Piece', symbol: 'pcs' }]}
                  locations={[
                    {
                      id: '22222222-2222-4222-8222-222222222221',
                      name: 'Main Warehouse',
                      code: 'WH-MAIN',
                      type: 'WAREHOUSE',
                      active: true,
                      allowNegative: false,
                    },
                  ]}
                  onClose={onClose}
                />
              </SheetContent>
            </Dialog>
          </AuthContext.Provider>
        </AppProviders>
      </MemoryRouter>,
    );

    const submitBtn = screen.getByRole('button', { name: /Create Item/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('SKU-001'), { target: { value: 'SKU-VAL-1' } });
    fireEvent.change(screen.getByPlaceholderText('Cordless Drill 18V'), {
      target: { value: 'Validation Drill' },
    });
    expect(submitBtn).toBeEnabled();

    const sellingInput = screen.getByPlaceholderText('1250.50') as HTMLInputElement;
    const costInput = screen.getByPlaceholderText('950.00') as HTMLInputElement;

    // Scientific notation / non-numeric chars are rejected
    fireEvent.change(sellingInput, { target: { value: '1e5' } });
    expect(sellingInput.value).toBe('');
    fireEvent.change(sellingInput, { target: { value: '100.00' } });
    fireEvent.change(costInput, { target: { value: '150.00' } });

    // Warn without blocking when selling < cost
    expect(screen.getByText(/Selling price is lower than cost price/i)).toBeInTheDocument();
    expect(submitBtn).toBeEnabled();

    // Reorder rules: empty differs from 0, min <= reorder <= max enforced
    fireEvent.click(screen.getByRole('button', { name: /Add Rule/i }));
    const minInput = screen.getByLabelText('Min stock');
    const reorderInput = screen.getByLabelText('Reorder level');
    const maxInput = screen.getByLabelText('Max stock');

    fireEvent.change(minInput, { target: { value: '' } });
    expect(await screen.findByText('Min is required.')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    fireEvent.change(minInput, { target: { value: '10' } });
    fireEvent.change(reorderInput, { target: { value: '5' } });
    expect(await screen.findByText('Reorder must be >= min.')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    fireEvent.change(reorderInput, { target: { value: '60' } });
    fireEvent.change(maxInput, { target: { value: '50' } });
    expect(await screen.findByText('Reorder must be <= max.')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    fireEvent.change(minInput, { target: { value: '0' } });
    fireEvent.change(reorderInput, { target: { value: '10.125' } });
    fireEvent.change(maxInput, { target: { value: '50' } });
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(postedItemBody).toMatchObject({
      sku: 'SKU-VAL-1',
      costPrice: '150.00',
      sellingPrice: '100.00',
    });
    expect(postedRulesBody).toEqual({
      rules: [
        {
          locationId: '22222222-2222-4222-8222-222222222221',
          min: 0,
          reorderLevel: 10.125,
          max: 50,
        },
      ],
    });
  });
});
