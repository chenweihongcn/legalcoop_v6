/**
 * 36 System Document Templates — HTML content + variable definitions
 * Used by: seed script + backend template API
 */
module.exports = function getSystemTemplates() {
  return [
    // ═══════ 诉前准备 (6) ═══════
    { id: 'TPL-001', name: '委托代理合同', category: '诉前准备', stages: ['PRE_PROCEDURE_NOT_STARTED'],
      variables: ['案件名称','申请人姓名','律师姓名','律所全称','律所地址','标的金额','标的金额大写','当前日期'],
      description: '律师事务所与委托人签订的代理合同',
      content_html: `<h1>委托代理合同</h1>
<p style="text-align:center">合同编号：{{内部编号}}</p>
<p><b>甲方（委托人）：</b>{{申请人姓名}}</p>
<p><b>乙方（受托人）：</b>{{律所全称}}</p>
<p>地址：{{律所地址}}</p>
<h2>一、委托事项</h2>
<p>甲方因 <b>{{案件名称}}</b> 一案，委托乙方指派律师 <b>{{律师姓名}}</b> 作为代理人参加诉讼/执行活动。</p>
<h2>二、代理权限</h2>
<p>☐ 一般代理 &nbsp; ☐ 特别授权代理（代为承认、放弃、变更诉讼请求，进行和解，提起反诉、上诉）</p>
<h2>三、案件标的</h2>
<p>本案标的金额为人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）。</p>
<h2>四、代理费用</h2>
<p>代理费用及支付方式详见附件《收费协议》。</p>
<h2>五、合同期限</h2>
<p>本合同自签订之日起生效，至本案审结执行终结或双方协商解除之日止。</p>
<h2>六、双方权利义务</h2>
<p>（详见合同条款附页）</p>
<p style="text-align:right;margin-top:60px"><b>甲方（签章）：</b>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>乙方（盖章）：</b></p>
<p style="text-align:right">日期：{{当前日期}}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;日期：{{当前日期}}</p>` },

    { id: 'TPL-002', name: '授权委托书（特别授权）', category: '诉前准备', stages: ['PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_ONGOING','PRE_EXECUTION','FIRST_ENFORCEMENT'],
      variables: ['案件名称','申请人姓名','申请人身份证','律师姓名','执业证号','律所全称','法院全称','当前日期'],
      description: '诉讼代理特别授权委托书',
      content_html: `<h1>授权委托书</h1>
<p>委托人：{{申请人姓名}}，身份证号：{{申请人身份证}}</p>
<p>受委托人：{{律师姓名}}，执业证号：{{执业证号}}</p>
<p>执业机构：{{律所全称}}</p>
<p>现委托上述受委托人在 <b>{{案件名称}}</b> 一案中，作为委托人的诉讼代理人。</p>
<h2>代理权限：特别授权</h2>
<p>代为承认、放弃、变更诉讼请求，进行和解，提起反诉或上诉，代为签收法律文书，代为申请执行，代为领取执行款项。</p>
<p style="text-align:right;margin-top:60px">委托人（签名/盖章）：</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-003', name: '授权委托书（一般授权）', category: '诉前准备', stages: ['PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_ONGOING'],
      variables: ['案件名称','申请人姓名','申请人身份证','律师姓名','执业证号','律所全称','当前日期'],
      description: '诉讼代理一般授权委托书',
      content_html: `<h1>授权委托书</h1>
<p>委托人：{{申请人姓名}}，身份证号：{{申请人身份证}}</p>
<p>受委托人：{{律师姓名}}，执业证号：{{执业证号}}</p>
<p>执业机构：{{律所全称}}</p>
<p>现委托上述受委托人在 <b>{{案件名称}}</b> 一案中，作为委托人的诉讼代理人。</p>
<h2>代理权限：一般代理</h2>
<p>代为出庭参加诉讼活动，代为调查取证，代为签收法律文书。</p>
<p style="text-align:right;margin-top:60px">委托人（签名/盖章）：</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-004', name: '财产保全申请书', category: '诉前准备', stages: ['PRE_PROCEDURE_ONGOING','PRE_EXECUTION'],
      variables: ['案件名称','申请人姓名','申请人地址','被执行人姓名','被执行人地址','法院全称','标的金额','标的金额大写','当前日期'],
      description: '诉前/诉中财产保全申请',
      content_html: `<h1>财产保全申请书</h1>
<p>申请人：{{申请人姓名}}，住址：{{申请人地址}}</p>
<p>被申请人：{{被执行人姓名}}，住址：{{被执行人地址}}</p>
<h2>申请请求</h2>
<p>请求贵院依法冻结、查封、扣押被申请人 {{被执行人姓名}} 名下价值人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）的财产。</p>
<h2>事实与理由</h2>
<p>申请人与被申请人因 <b>{{案件名称}}</b> 一案，申请人有充分理由认为，如不立即采取财产保全措施，将使申请人的合法权益受到难以弥补的损害。</p>
<p>申请人愿依法提供担保。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:60px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-005', name: '担保函', category: '诉前准备', stages: ['PRE_PROCEDURE_ONGOING'],
      variables: ['案件名称','申请人姓名','律所全称','法院全称','标的金额','标的金额大写','当前日期'],
      description: '财产保全担保函',
      content_html: `<h1>担保函</h1>
<p><b>{{法院全称}}</b>：</p>
<p>本所 {{律所全称}} 就 <b>{{案件名称}}</b> 一案中 {{申请人姓名}} 申请财产保全一事，自愿以本所资产为上述财产保全申请提供担保。</p>
<p>担保金额：人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）。</p>
<p>如因申请财产保全错误给被申请人造成损失的，本所愿承担赔偿责任。</p>
<p style="text-align:right;margin-top:60px">担保人：{{律所全称}}（盖章）</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-006', name: '证据清单', category: '诉前准备', stages: ['PRE_PROCEDURE_ONGOING','PRE_EXECUTION'],
      variables: ['案件名称','申请人姓名','法院全称','当前日期'],
      description: '向法院提交的证据目录',
      content_html: `<h1>证据清单</h1>
<p>案件名称：{{案件名称}}</p>
<p>提交人：{{申请人姓名}}</p>
<table><thead><tr><th>序号</th><th>证据名称</th><th>证据形式</th><th>证明目的</th><th>页码</th></tr></thead>
<tbody><tr><td>1</td><td></td><td>☐书证 ☐物证 ☐电子数据</td><td></td><td></td></tr>
<tr><td>2</td><td></td><td>☐书证 ☐物证 ☐电子数据</td><td></td><td></td></tr>
<tr><td>3</td><td></td><td>☐书证 ☐物证 ☐电子数据</td><td></td><td></td></tr></tbody></table>
<p>以上证据均为真实、合法取得，如有不实，愿承担相应法律责任。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">提交人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    // ═══════ 执前审理 (5) ═══════
    { id: 'TPL-007', name: '民事起诉状', category: '执前审理', stages: ['PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_ONGOING'],
      variables: ['案件名称','申请人姓名','申请人身份证','申请人地址','申请人电话','被执行人姓名','被执行人身份证','被执行人地址','法院全称','标的金额','标的金额大写','当前日期'],
      description: '向法院提交的民事起诉状',
      content_html: `<h1>民事起诉状</h1>
<p><b>原告：</b>{{申请人姓名}}，身份证号：{{申请人身份证}}</p>
<p>住址：{{申请人地址}}，联系电话：{{申请人电话}}</p>
<p><b>被告：</b>{{被执行人姓名}}，身份证号：{{被执行人身份证}}</p>
<p>住址：{{被执行人地址}}</p>
<h2>诉讼请求</h2>
<p>一、判令被告向原告支付人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）；</p>
<p>二、判令被告承担本案全部诉讼费用。</p>
<h2>事实与理由</h2>
<p>（请在此处填写案件事实经过及法律依据）</p>
<p>综上所述，原告的诉讼请求事实清楚、证据充分、于法有据，恳请贵院依法支持原告的全部诉讼请求。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:60px">具状人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-008', name: '仲裁申请书', category: '执前审理', stages: ['PRE_PROCEDURE_ONGOING'],
      variables: ['案件名称','申请人姓名','申请人地址','被执行人姓名','被执行人地址','标的金额','标的金额大写','当前日期'],
      description: '提交仲裁委员会的申请书',
      content_html: `<h1>仲裁申请书</h1>
<p><b>申请人：</b>{{申请人姓名}}，住址：{{申请人地址}}</p>
<p><b>被申请人：</b>{{被执行人姓名}}，住址：{{被执行人地址}}</p>
<h2>仲裁请求</h2>
<p>一、裁决被申请人向申请人支付人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）；</p>
<p>二、裁决被申请人承担本案仲裁费用。</p>
<h2>事实与理由</h2>
<p>（请在此处填写争议事实及仲裁依据）</p>
<p style="text-align:right;margin-top:60px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-009', name: '代理意见书', category: '执前审理', stages: ['PRE_EXECUTION'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','律师姓名','律所全称','法院全称','当前日期'],
      description: '庭审代理意见',
      content_html: `<h1>代理意见书</h1>
<p>案号：{{法院案号}}</p>
<p>尊敬的审判长、审判员：</p>
<p>{{律所全称}} 接受 {{申请人姓名}} 的委托，指派 {{律师姓名}} 律师作为其在 <b>{{案件名称}}</b> 一案中的诉讼代理人。现就本案发表如下代理意见：</p>
<h2>一、案件事实</h2>
<p>（请在此处阐述案件事实）</p>
<h2>二、法律适用</h2>
<p>（请在此处引用相关法律条文）</p>
<h2>三、代理意见</h2>
<p>综上，恳请贵院依法支持原告/申请人的全部诉讼请求。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">代理人：{{律师姓名}}</p>
<p style="text-align:right">{{律所全称}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-010', name: '调解方案', category: '执前审理', stages: ['PRE_EXECUTION'],
      variables: ['案件名称','申请人姓名','被执行人姓名','标的金额','当前日期'],
      description: '诉讼中调解方案',
      content_html: `<h1>调解方案</h1>
<p>案件：{{案件名称}}</p>
<p>甲方：{{申请人姓名}}</p>
<p>乙方：{{被执行人姓名}}</p>
<h2>调解方案内容</h2>
<p>一、乙方同意向甲方支付人民币 <b>{{标的金额}}</b> 元；</p>
<p>二、支付方式：（一次性/分期，请填写）；</p>
<p>三、如乙方未按时履行，甲方有权申请强制执行。</p>
<p style="text-align:right;margin-top:60px">甲方：{{申请人姓名}}&nbsp;&nbsp;&nbsp;&nbsp;乙方：{{被执行人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-011', name: '庭审笔录模板', category: '执前审理', stages: ['PRE_EXECUTION'],
      variables: ['案件名称','法院案号','法院全称','承办法官','申请人姓名','被执行人姓名','律师姓名','当前日期'],
      description: '庭审记录模板',
      content_html: `<h1>庭审笔录</h1>
<p>案号：{{法院案号}}</p>
<p>案件：{{案件名称}}</p>
<p>审判机关：{{法院全称}}</p>
<p>审判长/独任审判员：{{承办法官}}</p>
<p>开庭时间：{{当前日期}}</p>
<table><thead><tr><th>到庭人员</th><th>身份</th></tr></thead>
<tbody><tr><td>{{申请人姓名}}</td><td>原告/申请人</td></tr>
<tr><td>{{律师姓名}}</td><td>原告代理人</td></tr>
<tr><td>{{被执行人姓名}}</td><td>被告/被申请人</td></tr></tbody></table>
<h2>庭审记录</h2>
<p><b>法庭调查阶段：</b></p>
<p>（记录要点）</p>
<p><b>举证质证阶段：</b></p>
<p>（记录要点）</p>
<p><b>法庭辩论阶段：</b></p>
<p>（记录要点）</p>
<p><b>最后陈述：</b></p>
<p>（记录要点）</p>` },

    // ═══════ 申请执行 (4) ═══════
    { id: 'TPL-012', name: '执行申请书', category: '申请执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','申请人身份证','申请人地址','被执行人姓名','被执行人身份证','被执行人地址','法院全称','标的金额','标的金额大写','当前日期'],
      description: '申请强制执行',
      content_html: `<h1>执行申请书</h1>
<p><b>申请执行人：</b>{{申请人姓名}}，身份证号：{{申请人身份证}}，住址：{{申请人地址}}</p>
<p><b>被执行人：</b>{{被执行人姓名}}，身份证号：{{被执行人身份证}}，住址：{{被执行人地址}}</p>
<h2>申请事项</h2>
<p>一、请求强制执行被执行人向申请执行人支付人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）；</p>
<p>二、请求被执行人承担迟延履行期间的加倍债务利息；</p>
<p>三、请求被执行人承担本案执行费用。</p>
<h2>事实与理由</h2>
<p>依据 {{法院全称}} 作出的（{{法院案号}}）生效法律文书，被执行人 {{被执行人姓名}} 应向申请执行人支付上述款项，但被执行人至今未履行。</p>
<p>根据《中华人民共和国民事诉讼法》第二百四十三条之规定，特申请贵院强制执行。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:60px">申请执行人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-013', name: '财产线索清单', category: '申请执行', stages: ['FIRST_ENFORCEMENT','RESTORED_ENFORCEMENT'],
      variables: ['案件名称','法院案号','被执行人姓名','当前日期'],
      description: '已知财产线索汇总清单',
      content_html: `<h1>财产线索清单</h1>
<p>案件：{{案件名称}} &nbsp; 案号：{{法院案号}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<table><thead><tr><th>序号</th><th>财产类型</th><th>财产描述</th><th>线索来源</th><th>预估价值</th></tr></thead>
<tbody><tr><td>1</td><td>银行存款</td><td></td><td></td><td></td></tr>
<tr><td>2</td><td>不动产</td><td></td><td></td><td></td></tr>
<tr><td>3</td><td>车辆</td><td></td><td></td><td></td></tr>
<tr><td>4</td><td>股权/证券</td><td></td><td></td><td></td></tr></tbody></table>
<p>以上线索经核查属实。</p>
<p style="text-align:right;margin-top:40px">提交日期：{{当前日期}}</p>` },

    { id: 'TPL-014', name: '被执行人信息表', category: '申请执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['被执行人姓名','被执行人身份证','被执行人地址','当前日期'],
      description: '被执行人详细信息登记表',
      content_html: `<h1>被执行人信息表</h1>
<table>
<tr><td><b>姓名/名称</b></td><td>{{被执行人姓名}}</td></tr>
<tr><td><b>身份证号/统一社会信用代码</b></td><td>{{被执行人身份证}}</td></tr>
<tr><td><b>住所地</b></td><td>{{被执行人地址}}</td></tr>
<tr><td><b>联系电话</b></td><td></td></tr>
<tr><td><b>经常居住地</b></td><td></td></tr>
<tr><td><b>工作单位</b></td><td></td></tr>
<tr><td><b>已知银行账号</b></td><td></td></tr>
<tr><td><b>已知不动产</b></td><td></td></tr>
<tr><td><b>已知车辆</b></td><td></td></tr>
</table>
<p style="text-align:right;margin-top:20px">填表日期：{{当前日期}}</p>` },

    { id: 'TPL-015', name: '送达地址确认书', category: '申请执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','申请人姓名','申请人地址','申请人电话','当前日期'],
      description: '确认送达地址',
      content_html: `<h1>送达地址确认书</h1>
<p>本人/本单位 <b>{{申请人姓名}}</b> 在 {{案件名称}} 一案中确认以下送达地址：</p>
<table>
<tr><td><b>详细地址</b></td><td>{{申请人地址}}</td></tr>
<tr><td><b>邮编</b></td><td></td></tr>
<tr><td><b>联系电话</b></td><td>{{申请人电话}}</td></tr>
<tr><td><b>电子邮箱</b></td><td></td></tr>
</table>
<p>上述地址为接收法院送达诉讼文书的确认地址。因提供地址不准确或变更后未及时告知法院，导致诉讼文书无法送达或未及时送达的，由本人/本单位自行承担法律后果。</p>
<p style="text-align:right;margin-top:40px">确认人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    // ═══════ 首次执行 (7) ═══════
    { id: 'TPL-016', name: '财产调查申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','法院全称','当前日期'],
      description: '申请法院调查被执行人财产',
      content_html: `<h1>财产调查申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院依法对被执行人 {{被执行人姓名}} 的财产状况进行调查，包括但不限于：</p>
<p>一、被执行人名下的银行账户及存款情况；</p>
<p>二、被执行人名下的不动产权属情况；</p>
<p>三、被执行人名下的车辆登记情况；</p>
<p>四、被执行人的工商登记及股权情况。</p>
<h2>事实与理由</h2>
<p>根据《最高人民法院关于民事执行中财产调查若干问题的规定》，申请人已穷尽自行调查手段，仍无法查明被执行人全部财产状况，特请求贵院协助调查。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-017', name: '律师调查令申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT','RESTORED_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','律师姓名','执业证号','律所全称','被执行人姓名','法院全称','当前日期'],
      description: '向法院申请调查令',
      content_html: `<h1>律师调查令申请书</h1>
<p>案号：{{法院案号}}</p>
<p>申请人代理律师：{{律师姓名}}，执业证号：{{执业证号}}</p>
<p>执业机构：{{律所全称}}</p>
<h2>申请事项</h2>
<p>请求贵院签发律师调查令，授权本律师向有关单位调取被执行人 {{被执行人姓名}} 的以下信息：</p>
<p>一、（请填写具体调查事项）；</p>
<p>二、（请填写具体调查事项）。</p>
<h2>事实与理由</h2>
<p>在 {{案件名称}} 执行案件中，申请执行人因客观原因无法自行取得上述信息，根据相关规定，请求贵院签发调查令。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人代理律师：{{律师姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-018', name: '限制高消费申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','被执行人身份证','法院全称','标的金额','当前日期'],
      description: '申请限制被执行人高消费',
      content_html: `<h1>限制高消费申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}，身份证号：{{被执行人身份证}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院依法对被执行人 {{被执行人姓名}} 采取限制高消费措施。</p>
<h2>事实与理由</h2>
<p>被执行人在 {{案件名称}} 一案中负有支付人民币 {{标的金额}} 元的义务，被执行人未按期履行且未如实报告财产。根据《最高人民法院关于限制被执行人高消费及有关消费的若干规定》第一条，申请人请求对被执行人采取限制高消费措施。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-019', name: '纳入失信名单申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','被执行人身份证','法院全称','当前日期'],
      description: '申请将被执行人纳入失信名单',
      content_html: `<h1>纳入失信被执行人名单申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}，身份证号：{{被执行人身份证}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院将被执行人 {{被执行人姓名}} 纳入失信被执行人名单并予以公开。</p>
<h2>事实与理由</h2>
<p>被执行人在 {{案件名称}} 一案中，有能力履行而拒不履行生效法律文书确定的义务。根据《最高人民法院关于公布失信被执行人名单信息的若干规定》第一条，被执行人的行为已构成失信，申请人据此请求将其纳入失信被执行人名单。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-020', name: '搜查申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','被执行人姓名','被执行人地址','法院全称','申请人姓名','当前日期'],
      description: '申请搜查被执行人住所',
      content_html: `<h1>搜查申请书</h1>
<p>案号：{{法院案号}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<h2>申请事项</h2>
<p>请求贵院依法对被执行人 {{被执行人姓名}} 位于 {{被执行人地址}} 的住所进行搜查。</p>
<h2>事实与理由</h2>
<p>在 {{案件名称}} 执行案件中，有证据表明被执行人可能在上述地址隐匿财产。根据《中华人民共和国民事诉讼法》第二百五十条之规定，特申请贵院依法搜查。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-021', name: '追加被执行人申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT','RESTORED_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','法院全称','当前日期'],
      description: '申请追加被执行人',
      content_html: `<h1>追加被执行人申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>原被执行人：{{被执行人姓名}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院依法追加（请填写拟追加人姓名/名称）为本案被执行人。</p>
<h2>事实与理由</h2>
<p>（请在此处填写追加被执行人的事实理由及法律依据，如公司股东出资不实、财产混同等）</p>
<p>根据《最高人民法院关于民事执行中变更、追加当事人若干问题的规定》相关条款，特请求贵院追加上述主体为被执行人。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-022', name: '悬赏公告申请书', category: '首次执行', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','法院全称','标的金额','当前日期'],
      description: '申请发布执行悬赏公告',
      content_html: `<h1>悬赏公告申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院发布悬赏执行公告，公开征集被执行人 {{被执行人姓名}} 的财产线索。</p>
<p>申请人愿按照实际执行到位金额的 ____% 向举报人支付悬赏金。</p>
<h2>事实与理由</h2>
<p>在 {{案件名称}} 一案中，标的金额 {{标的金额}} 元，本院穷尽执行措施后仍未能足额执行。为发现被执行人隐匿的财产，特申请发布悬赏公告。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    // ═══════ 续冻/续封 (2) ═══════
    { id: 'TPL-023', name: '续冻申请书', category: '续冻续封', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','法院全称','冻结银行名','冻结账号','冻结金额','冻结到期日','当前日期'],
      description: '续冻银行账户申请',
      content_html: `<h1>续行冻结申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院对被执行人 {{被执行人姓名}} 在 {{冻结银行名}} 开设的账户（账号：{{冻结账号}}）中冻结金额人民币 {{冻结金额}} 元续行冻结。</p>
<h2>事实与理由</h2>
<p>原冻结措施将于 {{冻结到期日}} 到期。案件尚在执行过程中，被执行人仍未履行完毕，为保障申请人的合法权益，请求续行冻结。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-024', name: '续封申请书', category: '续冻续封', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','法院全称','查封地址','当前日期'],
      description: '续行查封不动产申请',
      content_html: `<h1>续行查封申请书</h1>
<p>申请人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<p>案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院对被执行人名下位于 <b>{{查封地址}}</b> 的不动产续行查封。</p>
<h2>事实与理由</h2>
<p>原查封措施即将到期，案件尚在执行过程中。根据《民事诉讼法》相关规定，请求续行查封以保障执行。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    // ═══════ 恢复执行 (2) ═══════
    { id: 'TPL-025', name: '恢复执行申请书', category: '恢复执行', stages: ['RESTORED_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','法院全称','标的金额','当前日期'],
      description: '终本后发现新财产线索申请恢复执行',
      content_html: `<h1>恢复执行申请书</h1>
<p>申请执行人：{{申请人姓名}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<p>原执行案号：{{法院案号}}</p>
<h2>申请事项</h2>
<p>请求贵院恢复执行申请人与被执行人之间的执行案件。</p>
<p>未执行标的：人民币 <b>{{标的金额}}</b> 元。</p>
<h2>事实与理由</h2>
<p>原案件因被执行人暂无可供执行财产，贵院裁定终结本次执行程序。现申请人发现被执行人有新的可供执行的财产线索（详见附件《新财产线索清单》），根据《民事诉讼法》第二百六十六条之规定，申请恢复执行。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">申请执行人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-026', name: '新财产线索证据清单', category: '恢复执行', stages: ['RESTORED_ENFORCEMENT'],
      variables: ['案件名称','法院案号','被执行人姓名','当前日期'],
      description: '恢复执行的新发现财产线索清单',
      content_html: `<h1>新财产线索证据清单</h1>
<p>案件：{{案件名称}} &nbsp; 原案号：{{法院案号}}</p>
<p>被执行人：{{被执行人姓名}}</p>
<table><thead><tr><th>序号</th><th>财产类型</th><th>财产描述</th><th>发现时间</th><th>线索来源</th><th>证据材料</th></tr></thead>
<tbody><tr><td>1</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>2</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>3</td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table>
<p>以上线索真实可靠，相关证据材料附后。</p>
<p style="text-align:right;margin-top:40px">提交日期：{{当前日期}}</p>` },

    // ═══════ 结案 (4) ═══════
    { id: 'TPL-027', name: '结案报告', category: '结案', stages: ['POST_TERMINATED_EXECUTION'],
      variables: ['案件名称','法院案号','内部编号','申请人姓名','被执行人姓名','律师姓名','律所全称','标的金额','已回款金额','剩余金额','当前日期'],
      description: '内部结案总结报告',
      content_html: `<h1>案件结案报告</h1>
<p>内部编号：{{内部编号}} &nbsp; 法院案号：{{法院案号}}</p>
<p>案件名称：{{案件名称}}</p>
<p>承办律师：{{律师姓名}} / {{律所全称}}</p>
<h2>一、案件概要</h2>
<p>申请人/原告：{{申请人姓名}}</p>
<p>被执行人/被告：{{被执行人姓名}}</p>
<h2>二、执行结果</h2>
<table>
<tr><td>标的金额</td><td>{{标的金额}}</td></tr>
<tr><td>已回款金额</td><td>{{已回款金额}}</td></tr>
<tr><td>剩余未执行</td><td>{{剩余金额}}</td></tr>
</table>
<h2>三、办案过程</h2>
<p>（请在此处总结案件办理主要过程及关键节点）</p>
<h2>四、经验总结</h2>
<p>（请在此处总结办案经验及教训）</p>
<p style="text-align:right;margin-top:40px">报告人：{{律师姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-028', name: '费用清算表', category: '结案', stages: ['POST_TERMINATED_EXECUTION'],
      variables: ['案件名称','内部编号','申请人姓名','标的金额','已回款金额','当前日期'],
      description: '案件费用清算汇总表',
      content_html: `<h1>费用清算表</h1>
<p>案件：{{案件名称}} &nbsp; 编号：{{内部编号}}</p>
<p>委托人：{{申请人姓名}}</p>
<table><thead><tr><th>项目</th><th>金额（元）</th><th>备注</th></tr></thead>
<tbody>
<tr><td><b>标的金额</b></td><td>{{标的金额}}</td><td></td></tr>
<tr><td><b>已回款金额</b></td><td>{{已回款金额}}</td><td></td></tr>
<tr><td>律师代理费</td><td></td><td></td></tr>
<tr><td>诉讼/执行费</td><td></td><td></td></tr>
<tr><td>保全费</td><td></td><td></td></tr>
<tr><td>查询/调查费</td><td></td><td></td></tr>
<tr><td>差旅费</td><td></td><td></td></tr>
<tr><td>其他费用</td><td></td><td></td></tr>
<tr><td><b>合计支出</b></td><td></td><td></td></tr>
<tr><td><b>净收益</b></td><td></td><td></td></tr>
</tbody></table>
<p style="text-align:right;margin-top:40px">制表日期：{{当前日期}}</p>` },

    { id: 'TPL-029', name: '电子卷宗目录', category: '结案', stages: ['POST_TERMINATED_EXECUTION'],
      variables: ['案件名称','内部编号','法院案号','当前日期'],
      description: '案件归档卷宗目录',
      content_html: `<h1>电子卷宗目录</h1>
<p>案件：{{案件名称}}</p>
<p>编号：{{内部编号}} &nbsp; 案号：{{法院案号}}</p>
<table><thead><tr><th>序号</th><th>材料名称</th><th>份数</th><th>页码</th><th>备注</th></tr></thead>
<tbody>
<tr><td>1</td><td>委托代理合同</td><td>1</td><td></td><td></td></tr>
<tr><td>2</td><td>授权委托书</td><td>1</td><td></td><td></td></tr>
<tr><td>3</td><td>起诉状/申请书</td><td>1</td><td></td><td></td></tr>
<tr><td>4</td><td>证据材料</td><td></td><td></td><td></td></tr>
<tr><td>5</td><td>法院裁判文书</td><td></td><td></td><td></td></tr>
<tr><td>6</td><td>执行材料</td><td></td><td></td><td></td></tr>
<tr><td>7</td><td>结案报告</td><td>1</td><td></td><td></td></tr>
<tr><td>8</td><td>费用清算表</td><td>1</td><td></td><td></td></tr>
</tbody></table>
<p style="text-align:right;margin-top:20px">归档日期：{{当前日期}}</p>` },

    { id: 'TPL-030', name: '客户结案通知书', category: '结案', stages: ['POST_TERMINATED_EXECUTION'],
      variables: ['案件名称','申请人姓名','律师姓名','律所全称','标的金额','已回款金额','当前日期'],
      description: '通知客户案件结案',
      content_html: `<h1>案件结案通知书</h1>
<p><b>{{申请人姓名}}</b> 先生/女士/单位：</p>
<p>您好！</p>
<p>{{律所全称}} 受您委托代理的 <b>{{案件名称}}</b> 一案，现已办结。现将案件情况通报如下：</p>
<h2>一、案件结果</h2>
<p>标的金额：{{标的金额}} 元</p>
<p>实际回款：{{已回款金额}} 元</p>
<h2>二、后续事项</h2>
<p>（请填写需客户注意的后续事项）</p>
<p>感谢您的信任与配合。如有其他法律需求，欢迎随时联系。</p>
<p style="text-align:right;margin-top:40px">{{律所全称}}</p>
<p style="text-align:right">承办律师：{{律师姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    // ═══════ 通用 (6) ═══════
    { id: 'TPL-031', name: '律师函', category: '通用', stages: ['PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_ONGOING'],
      variables: ['案件名称','申请人姓名','被执行人姓名','被执行人地址','律师姓名','律所全称','标的金额','标的金额大写','当前日期'],
      description: '催告/警告律师函',
      content_html: `<h1>律 师 函</h1>
<p><b>致：{{被执行人姓名}}</b></p>
<p>地址：{{被执行人地址}}</p>
<p>{{律所全称}} 依法接受 {{申请人姓名}} 的委托，就 <b>{{案件名称}}</b> 事宜，特发函如下：</p>
<p>一、{{申请人姓名}} 与贵方之间存在债权债务关系，贵方尚欠人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）。</p>
<p>二、现正式函告贵方，请于收到本函之日起 <b>十五日</b> 内全额清偿上述款项。</p>
<p>三、逾期未付，我方委托人将依法向人民法院提起诉讼/申请仲裁，届时贵方还需承担诉讼费、保全费、律师代理费及逾期利息等全部费用。</p>
<p>特此函告，望慎重对待。</p>
<p style="text-align:right;margin-top:40px">{{律所全称}}</p>
<p style="text-align:right">经办律师：{{律师姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-032', name: '情况说明', category: '通用', stages: ['PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_ONGOING','PRE_EXECUTION','FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','法院全称','律师姓名','律所全称','当前日期'],
      description: '向法院提交的情况说明',
      content_html: `<h1>情况说明</h1>
<p><b>{{法院全称}}</b>：</p>
<p>关于 {{案件名称}} 一案（案号：{{法院案号}}），现就有关情况说明如下：</p>
<p>一、（请在此处填写需要说明的情况）</p>
<p>二、（如有其他事项，请继续补充）</p>
<p>以上情况属实，如有不实愿承担法律责任。</p>
<p style="text-align:right;margin-top:40px">{{律所全称}}</p>
<p style="text-align:right">律师：{{律师姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-033', name: '代理词', category: '通用', stages: ['PRE_EXECUTION'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','律师姓名','律所全称','法院全称','当前日期'],
      description: '庭审代理词',
      content_html: `<h1>代 理 词</h1>
<p>案号：{{法院案号}}</p>
<p>尊敬的审判长、审判员：</p>
<p>{{律所全称}} 接受 {{申请人姓名}} 的委托，指派本律师 {{律师姓名}} 作为其在 {{案件名称}} 一案中的诉讼代理人。根据事实和法律，发表代理意见如下：</p>
<h2>一、基本事实</h2>
<p>（请在此处阐述案件基本事实）</p>
<h2>二、关于本案争议焦点的意见</h2>
<p>（请逐项阐述对各争议焦点的意见）</p>
<h2>三、法律依据</h2>
<p>（请列出支持代理意见的法律条文）</p>
<h2>四、总结</h2>
<p>综上所述，请求贵院依法支持原告/申请人的全部请求。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">代理人：{{律师姓名}}</p>
<p style="text-align:right">{{律所全称}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-034', name: '执行异议书', category: '通用', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','法院全称','当前日期'],
      description: '对执行行为提出异议',
      content_html: `<h1>执行异议书</h1>
<p>异议人：{{申请人姓名}}</p>
<p>案号：{{法院案号}}</p>
<h2>异议请求</h2>
<p>请求贵院依法撤销/变更下列执行行为：</p>
<p>（请在此处填写具体异议事项）</p>
<h2>事实与理由</h2>
<p>（请在此处填写异议事实及法律依据）</p>
<p>根据《中华人民共和国民事诉讼法》第二百三十二条之规定，特提出书面异议。</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">异议人：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-035', name: '执行异议之诉起诉状', category: '通用', stages: ['FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','申请人地址','被执行人姓名','法院全称','当前日期'],
      description: '案外人或当事人执行异议之诉',
      content_html: `<h1>执行异议之诉起诉状</h1>
<p><b>原告：</b>{{申请人姓名}}，住址：{{申请人地址}}</p>
<p><b>被告：</b>{{被执行人姓名}}</p>
<p>原执行案号：{{法院案号}}</p>
<h2>诉讼请求</h2>
<p>一、请求停止对（具体财产描述）的执行；</p>
<p>二、请求确认原告对上述财产享有足以排除执行的合法权益。</p>
<h2>事实与理由</h2>
<p>（请在此处填写异议之诉的事实与理由）</p>
<p style="text-align:center;margin-top:20px">此致</p>
<p style="text-align:center"><b>{{法院全称}}</b></p>
<p style="text-align:right;margin-top:40px">原告：{{申请人姓名}}</p>
<p style="text-align:right">{{当前日期}}</p>` },

    { id: 'TPL-036', name: '和解协议', category: '通用', stages: ['PRE_EXECUTION','FIRST_ENFORCEMENT'],
      variables: ['案件名称','法院案号','申请人姓名','被执行人姓名','标的金额','标的金额大写','当前日期'],
      description: '诉讼/执行和解协议',
      content_html: `<h1>和解协议</h1>
<p>案件名称：{{案件名称}}</p>
<p>案号：{{法院案号}}</p>
<p><b>甲方：</b>{{申请人姓名}}</p>
<p><b>乙方：</b>{{被执行人姓名}}</p>
<p>甲乙双方就上述纠纷，经友好协商，自愿达成如下和解协议：</p>
<h2>一、付款金额及方式</h2>
<p>乙方同意向甲方支付人民币 <b>{{标的金额}}</b> 元（大写：{{标的金额大写}}）。</p>
<p>支付方式：（请填写：一次性支付/分期支付及各期时间金额）</p>
<h2>二、违约责任</h2>
<p>如乙方未按本协议约定的期限和金额付款，甲方有权就全部未付金额向人民法院申请强制执行，且乙方需额外支付违约金人民币 _______ 元。</p>
<h2>三、其他约定</h2>
<p>本协议一式两份，甲乙双方各执一份，自双方签字/盖章之日起生效。</p>
<p style="text-align:right;margin-top:40px"><b>甲方（签章）：</b>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>乙方（签章）：</b></p>
<p style="text-align:right">日期：{{当前日期}}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;日期：{{当前日期}}</p>` },
  ];
};
