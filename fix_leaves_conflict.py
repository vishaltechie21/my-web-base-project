import re
import os

path = r"c:\Users\user\Desktop\maincrm\MaxRefactor\Maxpine_CRM\Client\src\pages\hrms\Leaves.tsx"

with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

# Fix first conflict
first_conflict = re.compile(r'<<<<<<< HEAD:Client/src/pages/hrms/Leaves\.tsx\nimport { HolidayService } from \'\.\./\.\./services/holidayService\'\nimport { supabase } from \'\.\./\.\./lib/supabase\'\nimport type { LeaveRequest, LeaveType, LeaveBalance, LeaveRequestStatus, Holiday, CreateHolidayData } from \'\.\./\.\./types/hrms\'\n=======\nimport { supabase } from \'\.\./\.\./\.\./supabase/lib/supabase\'\nimport type { LeaveRequest, LeaveType, LeaveBalance } from \'\.\./\.\./types/hrms\'\n>>>>>>> fc2e79a865d47612d92f1f73251a1151f43972b1:src/pages/hrms/Leaves\.tsx', re.MULTILINE)

replacement1 = """import { HolidayService } from '../../services/holidayService'
import { supabase } from '../../lib/supabase'
import type { LeaveRequest, LeaveType, LeaveBalance, LeaveRequestStatus, Holiday, CreateHolidayData } from '../../types/hrms'"""

new_content = first_conflict.sub(replacement1, content)

# Fix second conflict (remove everything between markers)
second_conflict = re.compile(r'<<<<<<< HEAD:Client/src/pages/hrms/Leaves\.tsx.*?=======.*?>>>>>>> fc2e79a865d47612d92f1f73251a1151f43972b1:src/pages/hrms/Leaves\.tsx', re.DOTALL)
new_content = second_conflict.sub('', new_content)

with open(path, 'w', encoding='utf-8') as f:
    f.write(new_content)

print("Fixed conflicts in Leaves.tsx")
