/** What else can be done with a saved paper: tell the other side, print labels, add transport details. */
import { useState } from 'react';
import { Alert, Button } from '@shared/components/ui';
import { usePrintFormat } from '@shared/print';
import { openWhatsApp } from '@shared/utils/whatsapp';
import type { FactoryDocument } from '../factoryTypes';
import { useFactoryAccess, useFactorySetup } from '../factoryQueries';
import { ewayReminder } from '../ewayBill';
import { canBeSent, paperMessage, phoneFor } from '../paperMessage';
import TransportForm from './TransportForm';

export default function PaperTools({ document, onLabels }: { document: FactoryDocument; onLabels: () => void }) {
  const setup = useFactorySetup();
  const definition = setup.documents[document.kind];
  const maySave = useFactoryAccess().may(definition.permission);
  const { name } = usePrintFormat('factory_document');
  const [isTransportOpen, setIsTransportOpen] = useState(false);
  if (document.status === 'cancelled') return null;

  const hasTransport = maySave && definition.fields.some(({ canComeLater }) => canComeLater);
  const isSent = canBeSent(document);
  const reminder = setup.settings && ewayReminder(document, setup.settings.gst);
  if (!hasTransport && !isSent && !definition.labels) return null;

  return (
    <div className="print-hide mb-3 space-y-2">
      {reminder && !isTransportOpen && <Alert tone="warning">{reminder}</Alert>}
      {isTransportOpen ? (
        <TransportForm document={document} onClose={() => setIsTransportOpen(false)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {isSent && (
            <Button variant="secondary" size="xs" icon="fa-brands fa-whatsapp" onClick={() => openWhatsApp(phoneFor(document, setup), paperMessage(document, definition.label, definition.dueLabel, name))}>
              Send on WhatsApp
            </Button>
          )}
          {definition.labels && <Button variant="secondary" size="xs" icon="fa-solid fa-barcode" onClick={onLabels}>Labels</Button>}
          {hasTransport && <Button variant="secondary" size="xs" icon="fa-solid fa-truck" onClick={() => setIsTransportOpen(true)}>Transport and e-way bill</Button>}
        </div>
      )}
    </div>
  );
}
