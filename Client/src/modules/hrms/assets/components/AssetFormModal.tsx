import { useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Form, FormField, FormGrid, Input, Modal, Select, Textarea } from '@shared/components/ui';
import { FormActions } from '@shared/components/ui/FormActions';
import { errorMessage } from '@shared/utils/errorMessage';
import { ASSET_CONDITIONS, ASSET_KINDS, hrmsAssetApi } from '../api/assetService';
import type { HrmsAsset, HrmsAssetCategoryConfig, HrmsAssetCondition, HrmsAssetKind } from '../types';

export interface AssetFormModalProps {
  asset: HrmsAsset | null;
  categories: HrmsAssetCategoryConfig[];
  locations: string[];
  organizationId?: string | null;
  onSaved: () => void;
  onClose: () => void;
}

export default function AssetFormModal({
  asset,
  categories,
  locations,
  organizationId,
  onSaved,
  onClose,
}: AssetFormModalProps) {
  const [name, setName] = useState(asset?.name ?? '');
  const [assetTag, setAssetTag] = useState(asset?.asset_tag ?? '');
  const [category, setCategory] = useState(asset?.category ?? categories[0]?.name ?? 'Laptop');
  const [kind, setKind] = useState<HrmsAssetKind>(asset?.asset_kind ?? categories[0]?.kind ?? 'hardware');
  const [location, setLocation] = useState(asset?.location ?? locations[0] ?? '');
  const [brand, setBrand] = useState(asset?.brand ?? '');
  const [model, setModel] = useState(asset?.model ?? '');
  const [serial, setSerial] = useState(asset?.serial_number ?? '');
  const [imei, setImei] = useState(asset?.imei ?? '');
  const [condition, setCondition] = useState<HrmsAssetCondition>(asset?.condition ?? 'new');
  const [purchaseDate, setPurchaseDate] = useState(asset?.purchase_date ?? '');
  const [purchaseCost, setPurchaseCost] = useState(asset ? String(asset.purchase_cost) : '');
  const [vendorName, setVendorName] = useState(asset?.vendor_name ?? '');
  const [invoiceNo, setInvoiceNo] = useState(asset?.invoice_no ?? '');
  const [warrantyExpiry, setWarrantyExpiry] = useState(asset?.warranty_expiry_date ?? '');
  const [usefulLife, setUsefulLife] = useState(String(asset?.useful_life_months ?? 36));
  const [salvage, setSalvage] = useState(String(asset?.salvage_percent ?? 10));
  const [notes, setNotes] = useState(asset?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const onCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    const match = categories.find((c) => c.name === nextCat);
    if (match && !asset) {
      setKind(match.kind);
      setUsefulLife(String(match.useful_life_months));
      setSalvage(String(match.salvage_percent));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Asset name is required');
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<HrmsAsset> = {
        name: name.trim(),
        category: category.trim(),
        asset_kind: kind,
        location: location.trim() || null,
        brand: brand.trim() || null,
        model: model.trim() || null,
        serial_number: serial.trim() || null,
        imei: imei.trim() || null,
        condition,
        purchase_date: purchaseDate || null,
        purchase_cost: Number(purchaseCost) || 0,
        vendor_name: vendorName.trim() || null,
        invoice_no: invoiceNo.trim() || null,
        warranty_expiry_date: warrantyExpiry || null,
        useful_life_months: Number(usefulLife) || 36,
        salvage_percent: Number(salvage) || 0,
        notes: notes.trim() || null,
        ...(assetTag.trim() ? { asset_tag: assetTag.trim() } : {}),
      };
      if (asset) {
        await hrmsAssetApi.updateAsset(asset.id, payload, organizationId);
        toast.success('Asset updated');
      } else {
        await hrmsAssetApi.createAsset(payload, organizationId);
        toast.success('Asset added');
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={asset ? `Edit ${asset.asset_tag}` : 'Add Asset'}
      icon="fa-solid fa-laptop"
      size="xl"
      footer={
        <FormActions
          formId="hrms-asset-form"
          submitLabel={asset ? 'Save Changes' : 'Create Asset'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form id="hrms-asset-form" onSubmit={submit}>
        <FormGrid columns={2}>
          <FormField label="Asset Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. MacBook Air M3 13-inch" />
          </FormField>
          <FormField label="Asset Tag (leave blank for auto)">
            <Input value={assetTag} onChange={(e) => setAssetTag(e.target.value)} placeholder="e.g. AST-LAP-0001" disabled={Boolean(asset)} />
          </FormField>
          <FormField label="Category" required>
            <Input list="hrms-asset-cats" value={category} onChange={(e) => onCategoryChange(e.target.value)} />
            <datalist id="hrms-asset-cats">
              {categories.map((c) => <option key={c.name} value={c.name} />)}
            </datalist>
          </FormField>
          <FormField label="Kind">
            <Select
              value={kind}
              onChange={(e) => setKind(e.target.value as HrmsAssetKind)}
              options={ASSET_KINDS.map((k) => ({ value: k, label: k.replace('_', ' ') }))}
            />
          </FormField>
          <FormField label="Location">
            <Input list="hrms-asset-locs" value={location} onChange={(e) => setLocation(e.target.value)} />
            <datalist id="hrms-asset-locs">
              {locations.map((l) => <option key={l} value={l} />)}
            </datalist>
          </FormField>
          <FormField label="Condition">
            <Select
              value={condition}
              onChange={(e) => setCondition(e.target.value as HrmsAssetCondition)}
              options={ASSET_CONDITIONS.map((c) => ({ value: c, label: c }))}
            />
          </FormField>
          <FormField label="Brand"><Input value={brand} onChange={(e) => setBrand(e.target.value)} /></FormField>
          <FormField label="Model"><Input value={model} onChange={(e) => setModel(e.target.value)} /></FormField>
          <FormField label="Serial Number"><Input value={serial} onChange={(e) => setSerial(e.target.value)} /></FormField>
          <FormField label="IMEI (if mobile/SIM)"><Input value={imei} onChange={(e) => setImei(e.target.value)} /></FormField>
          <FormField label="Purchase Date"><Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} /></FormField>
          <FormField label="Purchase Cost (₹)"><Input type="number" min={0} step="0.01" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} /></FormField>
          <FormField label="Vendor"><Input value={vendorName} onChange={(e) => setVendorName(e.target.value)} /></FormField>
          <FormField label="Invoice No."><Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} /></FormField>
          <FormField label="Warranty Expiry"><Input type="date" value={warrantyExpiry} onChange={(e) => setWarrantyExpiry(e.target.value)} /></FormField>
          <FormField label="Useful Life (months)"><Input type="number" min={1} value={usefulLife} onChange={(e) => setUsefulLife(e.target.value)} /></FormField>
          <FormField label="Salvage Value (%)"><Input type="number" min={0} max={100} value={salvage} onChange={(e) => setSalvage(e.target.value)} /></FormField>
          <FormField label="Notes" className="sm:col-span-2">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </FormGrid>
      </Form>
    </Modal>
  );
}
